import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentContext, getSchoolSettings, getSubjectChapters, getTopicOverrideMap, type StudentContext } from '@/lib/data'
import { computeNextAction, computeRevisionQueue, type ProgressRow, type TopicRef } from '@/lib/motivation'
import type { Profile } from '@/lib/types'

/**
 * Today queue — ONE ordered list for the day, assembled ONLY from existing
 * recorded systems (mistake notebook, exam-plan days, spaced revision, the
 * mastery ladder, practice pools). Every item carries its reason and an
 * honest time estimate; nothing is shown when no suitable approved material
 * exists (a practice slot is omitted rather than invented when a subject has
 * no uploaded PYQs or published teacher questions).
 */

export interface TodayItem {
  kind: 'mistake' | 'plan' | 'revision' | 'next' | 'practice'
  title: string
  subjectName: string | null
  reason: string
  estMinutes: number
  href: string
  cta: string
}

export interface TodayQueue {
  items: TodayItem[]
  doneToday: number
  goalOptions: number[]
  openMistakes: number
  planSubjects: string[]
  notes: string[]
}

const MISTAKE_CAP = 3
const REVISION_CAP = 2

function isToday(iso: string): boolean {
  const d = new Date(iso)
  const now = new Date()
  return d.getUTCFullYear() === now.getUTCFullYear() && d.getUTCMonth() === now.getUTCMonth() && d.getUTCDate() === now.getUTCDate()
}

export async function buildTodayQueue(profile: Profile, ctx: StudentContext): Promise<TodayQueue> {
  const admin = createAdminClient()
  const settings = await getSchoolSettings(ctx.schoolId)
  const now = Date.now()

  const [{ data: attempts }, { data: mistakes }, { data: plans }, { data: progressRows }, { data: deadlines }, { data: planDays }] =
    await Promise.all([
      admin
        .from('practice_attempts')
        .select('subject_id, topic_id, correct, created_at')
        .eq('student_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(500),
      admin
        .from('mistake_notebook')
        .select('id, prompt, subject_id, topic_id, resolved, question_id, updated_at')
        .eq('student_id', profile.id)
        .eq('resolved', false)
        .order('updated_at', { ascending: false })
        .limit(50),
      admin
        .from('exam_plans')
        .select('id, subject_id')
        .eq('student_id', profile.id)
        .eq('status', 'active'),
      admin.from('topic_progress').select('topic_id, level, status, last_score, updated_at').eq('student_id', profile.id).limit(2000),
      admin
        .from('topic_deadlines')
        .select('topic_id, due_at, topics(title)')
        .eq('school_class_id', ctx.schoolClassId)
        .order('due_at')
        .limit(100),
      admin
        .from('exam_plan_days')
        .select('id, plan_id, day_date, tasks, status')
        .eq('status', 'planned')
        .order('day_date')
        .limit(200)
    ])

  const attemptsList = attempts ?? []
  const doneToday = attemptsList.filter((a) => isToday(a.created_at)).length
  const progress = (progressRows ?? []) as ProgressRow[]

  // ---- Topic universe (same sources as the dashboard — no duplicate definitions)
  const subjectsWithTopics = await Promise.all(
    ctx.subjects.map(async (s) => ({
      subject: s,
      chapters: await getSubjectChapters(s.id),
      overrides: await getTopicOverrideMap(ctx.schoolClassId, s.id)
    }))
  )
  const topics: TopicRef[] = subjectsWithTopics.flatMap(({ subject, chapters, overrides }) =>
    chapters.flatMap((c) =>
      c.topics
        .filter((t) => overrides.get(t.id) !== 'excluded')
        .map((t) => ({
          id: t.id,
          title: t.title,
          chapterId: c.id,
          chapterTitle: `Ch ${c.number}. ${c.title}`,
          chapterNumber: c.number,
          subjectId: subject.id,
          subjectName: subject.name
        }))
    )
  )
  const subjectName = (id: string | null) => ctx.subjects.find((s) => s.id === id)?.name ?? null

  const items: TodayItem[] = []
  const notes: string[] = []
  const usedHrefs = new Set<string>()

  // ---- 1) Mistakes to clear (a miss you have not answered correctly yet)
  const openMistakes = (mistakes ?? []).length
  for (const m of (mistakes ?? []).slice(0, MISTAKE_CAP)) {
    const sn = subjectName(m.subject_id)
    items.push({
      kind: 'mistake',
      title: m.prompt.length > 90 ? `${m.prompt.slice(0, 90)}…` : m.prompt,
      subjectName: sn,
      reason: 'Missed earlier — answer it correctly to clear it (revealing the solution never clears a mistake).',
      estMinutes: 3,
      href: '/student/mistakes',
      cta: 'Try again'
    })
    usedHrefs.add('/student/mistakes')
  }

  // ---- 2) Exam-prep tasks scheduled for today (transparent reasons come from the plan)
  const todayIso = new Date().toISOString().slice(0, 10)
  const activePlanIds = new Set((plans ?? []).map((p) => p.id))
  const planSubjectNames: string[] = []
  for (const p of plans ?? []) planSubjectNames.push(subjectName(p.subject_id) ?? 'your subject')
  const todayDay = (planDays ?? []).find((d) => activePlanIds.has(d.plan_id) && d.day_date === todayIso)
  if (todayDay) {
    for (const task of (todayDay.tasks ?? []) as { title: string; reason: string; estMinutes: number; href: string; kind: string }[]) {
      if (!task?.href || usedHrefs.has(task.href)) continue
      items.push({
        kind: 'plan',
        title: task.title,
        subjectName: planSubjectNames[0] ?? null,
        reason: task.reason || 'From your exam-prep plan for today.',
        estMinutes: task.estMinutes ?? 8,
        href: task.href,
        cta: task.kind === 'quiz' || task.kind === 'mock' ? 'Take it' : 'Start'
      })
      usedHrefs.add(task.href)
    }
  }

  // ---- 3) Spaced revision (short review sets from recorded results)
  const lastAttemptByTopic = new Map<string, string>()
  for (const a of attemptsList) {
    if (a.topic_id && !lastAttemptByTopic.has(a.topic_id)) lastAttemptByTopic.set(a.topic_id, a.created_at)
  }
  const upcomingDeadlines = (deadlines ?? [])
    .filter((d) => new Date(d.due_at).getTime() >= now)
    .map((d) => ({ topic_id: d.topic_id, due_at: d.due_at }))
  const revision = computeRevisionQueue({ topics, progress, attemptsByTopic: lastAttemptByTopic, upcomingDeadlines, limit: REVISION_CAP })
  for (const r of revision) {
    if (usedHrefs.has(`/student/learn?topic=${r.topic.id}`)) continue
    items.push({
      kind: 'revision',
      title: r.topic.title,
      subjectName: r.topic.subjectName,
      reason: r.reason,
      estMinutes: r.estMinutes,
      href: `/student/learn?topic=${r.topic.id}`,
      cta: 'Review'
    })
    usedHrefs.add(`/student/learn?topic=${r.topic.id}`)
  }

  // ---- 4) The single next step (catch-up → needs-review → continue → new topic)
  const overdueTopicIds = (deadlines ?? [])
    .filter((d) => new Date(d.due_at).getTime() < now && progress.find((p) => p.topic_id === d.topic_id)?.status !== 'mastered')
    .map((d) => d.topic_id)
  const topicsByChapter = new Map<string, TopicRef[]>()
  for (const t of topics) {
    const list = topicsByChapter.get(t.chapterId) ?? []
    list.push(t)
    topicsByChapter.set(t.chapterId, list)
  }
  const masteredChapterIds = [...topicsByChapter.entries()]
    .filter(([, ts]) => ts.length > 0 && ts.every((t) => progress.find((p) => p.topic_id === t.id)?.status === 'mastered'))
    .map(([chapterId]) => chapterId)
  const next = computeNextAction({ topics, progress, overdueTopicIds, masteredChapterIds, attemptCount: attemptsList.length })
  if (next && !usedHrefs.has(next.href)) {
    items.push({
      kind: 'next',
      title: next.title,
      subjectName: next.subjectName,
      reason: next.reason,
      estMinutes: next.estMinutes,
      href: next.href,
      cta: next.cta
    })
    usedHrefs.add(next.href)
  }

  // ---- 5) New practice — ONLY when approved questions actually exist
  const practicePools = await Promise.all(
    ctx.subjects.map(async (s) => {
      const [{ count: pyqCount }, { count: noteCount }] = await Promise.all([
        admin.from('pyqs').select('id', { count: 'exact', head: true }).eq('subject_id', s.id).eq('status', 'active'),
        admin
          .from('school_notes')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', ctx.schoolId)
          .eq('subject_id', s.id)
          .eq('kind', 'practice_question')
          .eq('status', 'published')
      ])
      return { subject: s, available: (pyqCount ?? 0) + (noteCount ?? 0) > 0 }
    })
  )
  const practiceSubject = practicePools.find((p) => p.available)?.subject ?? null
  if (practiceSubject) {
    items.push({
      kind: 'practice',
      title: `New practice — ${practiceSubject.name}`,
      subjectName: practiceSubject.name,
      reason: 'Previous-year questions and teacher practice sets for this subject are available.',
      estMinutes: 10,
      href: `/student/practice?subject=${practiceSubject.id}`,
      cta: 'Practise'
    })
  } else if (ctx.subjects.length > 0) {
    notes.push('No new-practice task was added: no uploaded previous-year questions or published teacher questions exist yet.')
  }

  return {
    items,
    doneToday,
    goalOptions: [5, 10, 15, 20],
    openMistakes,
    planSubjects: planSubjectNames,
    notes
  }
}
