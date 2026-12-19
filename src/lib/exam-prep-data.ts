import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { estimateTopicMinutes } from '@/lib/motivation'
import {
  buildSchedule,
  computeReadiness,
  type BuiltSchedule,
  type ReadinessResult,
  type SelfStatus,
  type TopicInput
} from '@/lib/exam-prep'

/**
 * Exam prep data layer — loads the REAL signals for a student's plan from the
 * existing systems (curriculum tree, teacher topic overrides, recorded
 * topic_progress ladder, uploaded PYQ counts), builds/refreshes the persisted
 * schedule, and never touches anything outside the student's own plan rows.
 */

export interface PlanRow {
  id: string
  student_id: string
  subject_id: string
  exam_date: string
  daily_minutes: number
  status: 'active' | 'archived'
  created_at: string
  updated_at: string
}

const todayIso = () => new Date().toISOString().slice(0, 10)

export async function loadTopicsForPlan(
  subjectId: string,
  schoolClassId: string,
  progressRows: { topic_id: string; level: string; status: string; last_score: number | null }[],
  selfStatuses: Map<string, SelfStatus>
): Promise<TopicInput[]> {
  const admin = createAdminClient()
  const { data: chapters } = await admin
    .from('chapters')
    .select('id, number, title, status, topics(id, title, status)')
    .eq('subject_id', subjectId)
    .order('number')
  const activeChapters = (chapters ?? []).filter((c) => c.status === 'active')

  const { data: overrides } = await admin
    .from('topic_overrides')
    .select('topic_id, state')
    .eq('school_class_id', schoolClassId)
    .eq('subject_id', subjectId)
  const emphasized = new Set((overrides ?? []).filter((o) => o.state === 'emphasized').map((o) => o.topic_id))

  const { data: pyqRows } = await admin.from('pyqs').select('chapter_id').eq('subject_id', subjectId)
  const pyqByChapter = new Map<string, number>()
  for (const row of pyqRows ?? []) {
    if (row.chapter_id) pyqByChapter.set(row.chapter_id, (pyqByChapter.get(row.chapter_id) ?? 0) + 1)
  }

  const progressByTopic = new Map(progressRows.map((p) => [p.topic_id, p]))
  const topics: TopicInput[] = []
  for (const c of activeChapters) {
    const activeTopics = ((c.topics ?? []) as { id: string; title: string; status: string }[]).filter((t) => t.status === 'active')
    activeTopics.forEach((t, i) => {
      const p = progressByTopic.get(t.id)
      topics.push({
        id: t.id,
        title: t.title,
        chapterId: c.id,
        chapterNumber: c.number,
        chapterTitle: c.title,
        orderInChapter: i,
        estMinutes: estimateTopicMinutes(p?.status, p?.level),
        selfStatus: selfStatuses.get(t.id) ?? null,
        progressStatus: (p?.status as TopicInput['progressStatus']) ?? null,
        lastScore: p?.last_score ?? null,
        emphasized: emphasized.has(t.id),
        pyqCount: pyqByChapter.get(c.id) ?? 0
      })
    })
  }
  return topics
}

/** Days whose tasks were completed (their topics leave the queue). */
async function doneTopicIdsFor(planId: string): Promise<Set<string>> {
  const admin = createAdminClient()
  const { data: days } = await admin
    .from('exam_plan_days')
    .select('status, tasks')
    .eq('plan_id', planId)
  const out = new Set<string>()
  for (const d of days ?? []) {
    if (d.status !== 'done') continue
    for (const task of (d.tasks ?? []) as { topicId?: string | null }[]) {
      if (task.topicId) out.add(task.topicId)
    }
  }
  return out
}

/**
 * Regenerate the plan's schedule. Only FUTURE unplanned days are rewritten:
 * done days stay as history, missed days stay flagged. Idempotent — safe to
 * call after every relevant change (quiz submit, status change, settings
 * change, rollover).
 */
export async function recalculatePlan(planId: string, today: string = todayIso()): Promise<void> {
  const admin = createAdminClient()
  const { data: plan } = await admin
    .from('exam_plans')
    .select('id, student_id, subject_id, exam_date, daily_minutes, status')
    .eq('id', planId)
    .maybeSingle()
  if (!plan || plan.status !== 'active') return

  // Mark past planned days as missed (student did not complete them in time).
  await admin
    .from('exam_plan_days')
    .update({ status: 'missed' })
    .eq('plan_id', planId)
    .eq('status', 'planned')
    .lt('day_date', today)

  const { data: profile } = await admin.from('profiles').select('school_id, independent').eq('id', plan.student_id).maybeSingle()
  let schoolClassId: string | null = null
  if (profile?.independent) {
    // Same resolution as getStudentContext: the open school's lowest-grade
    // active section (deterministic — seeded sections share created_at).
    const { data: settings } = await admin
      .from('platform_settings')
      .select('open_access_enabled, open_school_id')
      .eq('id', 1)
      .maybeSingle()
    if (settings?.open_access_enabled && settings.open_school_id) {
      const { data: scs } = await admin
        .from('school_classes')
        .select('id, academic_year, classes(grade)')
        .eq('school_id', settings.open_school_id)
        .eq('status', 'active')
        .order('created_at')
      const ranked = (scs ?? []) as unknown as { id: string; academic_year: string; classes: { grade: number } | null }[]
      ranked.sort(
        (a, b) =>
          (a.classes?.grade ?? 99) - (b.classes?.grade ?? 99) ||
          a.academic_year.localeCompare(b.academic_year) ||
          a.id.localeCompare(b.id)
      )
      schoolClassId = ranked[0]?.id ?? null
    }
  } else if (profile?.school_id) {
    const { data: enrollments } = await admin
      .from('enrollments')
      .select('school_class_id, school_classes!inner(status)')
      .eq('student_id', plan.student_id)
      .eq('status', 'active')
      .limit(1)
    schoolClassId = (enrollments?.[0] as unknown as { school_class_id: string } | undefined)?.school_class_id ?? null
  }
  if (!schoolClassId) return

  const { data: progressRows } = await admin
    .from('topic_progress')
    .select('topic_id, level, status, last_score')
    .eq('student_id', plan.student_id)
  const { data: statusRows } = await admin
    .from('exam_topic_status')
    .select('topic_id, status')
    .eq('plan_id', planId)
  const selfStatuses = new Map((statusRows ?? []).map((r) => [r.topic_id, r.status as SelfStatus]))

  const topics = await loadTopicsForPlan(
    plan.subject_id,
    schoolClassId,
    (progressRows ?? []).map((r) => ({ topic_id: r.topic_id, level: r.level, status: r.status, last_score: r.last_score })),
    selfStatuses
  )

  const done = await doneTopicIdsFor(planId)
  const schedule = buildSchedule(topics, plan.exam_date, plan.daily_minutes, today, done, plan.subject_id)

  // Replace future planned days; keep done/missed history intact.
  await admin.from('exam_plan_days').delete().eq('plan_id', planId).eq('status', 'planned').gte('day_date', today)
  const rows = schedule.days
    .filter((d) => d.dayDate >= today)
    .map((d) => ({
      plan_id: planId,
      day_date: d.dayDate,
      day_index: d.dayIndex,
      kind: d.kind,
      capacity_minutes: d.capacityMinutes,
      tasks: d.tasks,
      status: 'planned' as const
    }))
  if (rows.length > 0) await admin.from('exam_plan_days').upsert(rows, { onConflict: 'plan_id,day_date', ignoreDuplicates: false })
  await admin.from('exam_plans').update({ updated_at: new Date().toISOString() }).eq('id', planId)
}

/** Recalculate every active plan of one student for one subject (quiz hook). */
export async function recalculateStudentPlans(studentId: string, subjectId?: string): Promise<number> {
  const admin = createAdminClient()
  let query = admin.from('exam_plans').select('id').eq('student_id', studentId).eq('status', 'active')
  if (subjectId) query = query.eq('subject_id', subjectId)
  const { data: plans } = await query
  let n = 0
  for (const p of plans ?? []) {
    try {
      await recalculatePlan(p.id)
      n++
    } catch (err) {
      console.error('exam_plan_recalc_failed', p.id, (err as Error).message)
    }
  }
  return n
}

export interface TaskView {
  kind: string
  title: string
  estMinutes: number
  reason: string
  href: string
  topicId: string | null
}

export interface PlanDashboard {
  plan: PlanRow
  topics: TopicInput[]
  chapterCount: number
  schedule: BuiltSchedule
  readiness: ReadinessResult
  daysLeft: number
  todayTasks: { dayId: string; tasks: TaskView[] } | null
  upcomingDays: { id: string; dayDate: string; dayIndex: number; kind: string; tasks: TaskView[] }[]
  historyStats: { done: number; missed: number }
  hasProgressData: boolean
  selfStatuses: Map<string, SelfStatus>
}

/** Everything the plan dashboard needs, in one call. */
export async function loadPlanDashboard(plan: PlanRow, ctx: { schoolClassId: string }): Promise<PlanDashboard> {
  const admin = createAdminClient()
  const today = todayIso()
  const [{ data: progressRows }, { data: statusRows }, { data: days }] = await Promise.all([
    admin.from('topic_progress').select('topic_id, level, status, last_score').eq('student_id', plan.student_id),
    admin.from('exam_topic_status').select('topic_id, status').eq('plan_id', plan.id),
    admin
      .from('exam_plan_days')
      .select('id, day_date, day_index, kind, tasks, status')
      .eq('plan_id', plan.id)
      .order('day_date')
  ])

  const selfStatuses = new Map((statusRows ?? []).map((r) => [r.topic_id, r.status as SelfStatus]))
  const topics = await loadTopicsForPlan(
    plan.subject_id,
    ctx.schoolClassId,
    (progressRows ?? []).map((r) => ({ topic_id: r.topic_id, level: r.level, status: r.status, last_score: r.last_score })),
    selfStatuses
  )
  const chapterCount = topics.reduce((m, t) => Math.max(m, t.chapterNumber), 0)

  const exam = new Date(`${plan.exam_date}T00:00:00Z`)
  const now = new Date(`${today}T00:00:00Z`)
  const daysLeft = Math.max(0, Math.round((exam.getTime() - now.getTime()) / 86_400_000))

  const dayRows = (days ?? []) as { id: string; day_date: string; day_index: number; kind: string; tasks: unknown; status: string }[]
  const todayRow = dayRows.find((d) => d.day_date === today && d.status === 'planned')
  const upcoming = dayRows.filter((d) => d.day_date > today && d.status === 'planned').slice(0, 14)
  const historyStats = {
    done: dayRows.filter((d) => d.status === 'done').length,
    missed: dayRows.filter((d) => d.status === 'missed').length
  }

  const { data: anyProgress } = await admin
    .from('topic_progress')
    .select('topic_id')
    .eq('student_id', plan.student_id)
    .limit(1)

  return {
    plan,
    topics,
    chapterCount,
    schedule: buildSchedule(topics, plan.exam_date, plan.daily_minutes, today, new Set(), plan.subject_id),
    readiness: computeReadiness(topics, chapterCount, daysLeft),
    daysLeft,
    todayTasks: todayRow ? { dayId: todayRow.id, tasks: (todayRow.tasks ?? []) as TaskView[] } : null,
    upcomingDays: upcoming.map((d) => ({ id: d.id, dayDate: d.day_date, dayIndex: d.day_index, kind: d.kind, tasks: (d.tasks ?? []) as TaskView[] })),
    historyStats,
    hasProgressData: (anyProgress ?? []).length > 0,
    selfStatuses
  }
}
