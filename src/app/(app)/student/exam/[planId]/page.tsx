import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { RolloverPing } from '@/components/exam-prep'
import {
  archiveExamPlan,
  markExamDayDone,
  recalculateExamPlan,
  setExamTopicStatus,
  updateExamPlanSettings
} from '@/actions/exam-actions'
import { PRIORITY_RULES } from '@/lib/exam-prep'
import { loadPlanDashboard } from '@/lib/exam-prep-data'
import { Badge, BackLink, Card, CardTitle, PageHeader } from '@/components/ui'
import type { SelfStatus } from '@/lib/exam-prep'
import type { TaskView } from '@/lib/exam-prep-data'

export const metadata = { title: 'Exam plan' }

const STATUS_LABEL: Record<SelfStatus, string> = {
  not_studied: 'Not studied',
  needs_revision: 'Needs revision',
  confident: 'Confident',
  not_sure: 'Not sure'
}

function TaskLine({ task, planId, dayId, canMark }: { task: TaskView; planId: string; dayId?: string; canMark?: boolean }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-slate-100 bg-white px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={task.kind === 'mock' ? 'rose' : task.kind === 'quiz' || task.kind === 'practice' ? 'amber' : 'emerald'}>
          {task.kind.replace('_', ' ')} · {task.estMinutes}m
        </Badge>
        <Link href={task.href} className="text-sm font-semibold text-slate-800 hover:text-rose-600 hover:underline">
          {task.title}
        </Link>
        {canMark && dayId ? (
          <ActionForm action={markExamDayDone} submitLabel="Done ✓" className="ml-auto inline">
            <input type="hidden" name="plan_id" value={planId} />
            <input type="hidden" name="day_id" value={dayId} />
          </ActionForm>
        ) : null}
      </div>
      <p className="text-xs text-slate-500">{task.reason}</p>
    </div>
  )
}

export default async function ExamPlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const profile = await requireRole('student')
  const { planId } = await params
  const ctx = await getStudentContext(profile)
  if (!ctx) notFound()

  const admin = createAdminClient()
  const { data: planRow } = await admin.from('exam_plans').select('*').eq('id', planId).maybeSingle()
  const plan = planRow as unknown as
    | { id: string; student_id: string; subject_id: string; exam_date: string; daily_minutes: number; status: string; created_at: string; updated_at: string }
    | null
  // Server-side authorization: only the owner (or the service paths) reach this.
  if (!plan || plan.student_id !== profile.id) notFound()

  const dash = await loadPlanDashboard(
    { ...plan, status: plan.status === 'archived' ? 'archived' : 'active' } as never,
    { schoolClassId: ctx.schoolClassId }
  )
  const subjectName = ctx.subjects.find((s) => s.id === plan.subject_id)?.name ?? 'Subject'

  // Group topics by chapter for the status editor.
  const chapters = new Map<string, { number: number; title: string; topics: typeof dash.topics }>()
  for (const t of dash.topics) {
    const arr = chapters.get(t.chapterId) ?? { number: t.chapterNumber, title: t.chapterTitle, topics: [] as typeof dash.topics }
    arr.topics.push(t)
    chapters.set(t.chapterId, arr)
  }

  const tomorrowIso = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)

  return (
    <>
      <BackLink href="/student/exam">All exam plans</BackLink>
      <PageHeader
        title={`Exam plan — ${subjectName}`}
        subtitle={`${ctx.boardName} · Class ${ctx.grade} · ${subjectName} · ${ctx.academicYear}. Built from your statuses, recorded quiz results, teacher priorities and uploaded previous-year papers.`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={dash.daysLeft <= 7 ? 'rose' : dash.daysLeft <= 30 ? 'amber' : 'emerald'}>
            {dash.daysLeft === 0 ? 'Exam today' : `${dash.daysLeft} day${dash.daysLeft === 1 ? '' : 's'} to exam`}
          </Badge>
          <Badge tone="slate">Exam: {plan.exam_date}</Badge>
          <Badge tone="slate">{plan.daily_minutes} min/day</Badge>
          {dash.historyStats.done > 0 ? <Badge tone="emerald">{dash.historyStats.done} sessions done</Badge> : null}
          {dash.historyStats.missed > 0 ? <Badge tone="amber">{dash.historyStats.missed} sessions missed — replanned</Badge> : null}
        </div>
      </PageHeader>

      <RolloverPing subjectId={plan.subject_id} />

      {/* Readiness — honest, evidence-based */}
      <Card className="mb-4">
        <CardTitle>
          Readiness: {dash.readiness.band} — {dash.readiness.pct}%
        </CardTitle>
        <ul className="mb-2 list-inside list-disc text-sm text-slate-600">
          {dash.readiness.evidence.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
        <p className="text-xs text-slate-400">{dash.readiness.note}</p>
      </Card>

      {/* Diagnostic / quick setup when progress data is incomplete */}
      {!dash.hasProgressData ? (
        <Card className="mb-4 border-amber-200 bg-amber-50">
          <CardTitle>Quick setup — we don&apos;t have quiz records for you yet</CardTitle>
          <p className="mb-2 text-sm text-slate-700">
            Mark what you have already covered below (takes a minute — it shapes the whole plan), and/or take a short
            diagnostic: a level-check quiz on your first topic. Your results feed straight back into the plan.
          </p>
          {dash.schedule.priorities.length > 0 ? (
            <Link
              href={`/student/learn?topic=${dash.topics[0]?.id ?? ''}`}
              className="btn-primary px-3 py-1.5 text-sm"
            >
              Take a short diagnostic quiz →
            </Link>
          ) : null}
        </Card>
      ) : null}

      {/* Today's tasks */}
      <Card className="mb-4">
        <CardTitle>Today&apos;s study tasks</CardTitle>
        {dash.todayTasks ? (
          <div className="flex flex-col gap-2">
            {dash.todayTasks.tasks.map((t, i) => (
              <TaskLine key={i} task={t} planId={plan.id} dayId={dash.todayTasks!.dayId} canMark />
            ))}
            <div className="mt-1 flex items-center gap-3">
              <ActionForm action={markExamDayDone} submitLabel="Done for today ✓" className="inline">
                <input type="hidden" name="plan_id" value={plan.id} />
                <input type="hidden" name="day_id" value={dash.todayTasks!.dayId} />
              </ActionForm>
              <span className="text-xs text-slate-400">Marking the day done recalculates the rest of the plan from tomorrow.</span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            No planned tasks for today{dash.daysLeft === 0 ? ' — the exam is today. Good luck — trust your preparation.' : ' — see the upcoming days below.'}
          </p>
        )}
      </Card>

      {/* Chapter/topic status editor */}
      <Card className="mb-4">
        <CardTitle>Your status per topic (update any time)</CardTitle>
        <p className="mb-3 text-xs text-slate-400">
          Changing a status immediately recalculates the plan. Progress from level-check quizzes is blended in automatically.
        </p>
        <div className="flex flex-col gap-4">
          {[...chapters.entries()].map(([chapterId, ch]) => (
            <div key={chapterId}>
              <p className="mb-2 text-sm font-bold text-slate-800">
                {ch.number}. {ch.title}
              </p>
              <div className="flex flex-col gap-2">
                {ch.topics.map((t) => {
                  const current = t.selfStatus ?? (t.progressStatus === 'mastered' ? 'confident' : t.progressStatus === 'needs_review' ? 'needs_revision' : 'not_studied')
                  return (
                    <div key={t.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 px-3 py-2">
                      <span className="min-w-40 flex-1 text-sm text-slate-700">{t.title}</span>
                      <div className="flex flex-wrap gap-1">
                        {(['not_studied', 'needs_revision', 'not_sure', 'confident'] as SelfStatus[]).map((st) => (
                          <ActionForm key={st} action={setExamTopicStatus} submitLabel={STATUS_LABEL[st]} className="inline">
                            <input type="hidden" name="plan_id" value={plan.id} />
                            <input type="hidden" name="topic_id" value={t.id} />
                            <input type="hidden" name="status" value={st} />
                          </ActionForm>
                        ))}
                      </div>
                      <Badge tone={current === 'confident' ? 'emerald' : current === 'not_studied' ? 'rose' : 'amber'}>
                        now: {STATUS_LABEL[current as SelfStatus] ?? current}
                      </Badge>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Deferred topics — honest about what didn't fit */}
      {dash.schedule.deferred.length > 0 ? (
        <Card className="mb-4 border-rose-200 bg-rose-50">
          <CardTitle>Deferred — did not fit in the time left ({dash.schedule.deferred.length})</CardTitle>
          <ul className="list-inside list-disc text-sm text-slate-700">
            {dash.schedule.deferred.map((d) => (
              <li key={d.topicId}>
                <strong>{d.title}</strong> — {d.reason}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Upcoming schedule */}
      <Card className="mb-4">
        <CardTitle>Upcoming plan</CardTitle>
        {dash.upcomingDays.length === 0 ? (
          <p className="text-sm text-slate-600">
            {dash.daysLeft === 0 ? 'The exam is today.' : 'No upcoming days planned — recalculate or extend the plan.'}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {dash.upcomingDays.map((d) => (
              <div key={d.id} className="rounded-lg border border-slate-100 p-3">
                <p className="mb-2 text-sm font-semibold text-slate-700">
                  Day {d.dayIndex} · {d.dayDate}
                  {d.kind === 'revision_buffer' ? ' · revision & mock' : ''}
                </p>
                <div className="flex flex-col gap-2">
                  {d.tasks.map((t, i) => (
                    <TaskLine key={i} task={t} planId={plan.id} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Transparent rules */}
      <Card className="mb-4">
        <CardTitle>How priorities are decided</CardTitle>
        <ul className="list-inside list-disc text-sm text-slate-600">
          {PRIORITY_RULES.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-400">
          Historical PYQ frequency counts only the papers uploaded on this platform. Where none exist, no weight is invented —
          curriculum fundamentals decide instead. Every task in the plan shows its own reason.
        </p>
      </Card>

      {/* Settings */}
      <Card className="mb-4">
        <CardTitle>Plan settings</CardTitle>
        <div className="flex flex-wrap items-end gap-6">
          <ActionForm action={updateExamPlanSettings} submitLabel="Save & recalculate" className="max-w-md">
            <input type="hidden" name="plan_id" value={plan.id} />
            <label className="label" htmlFor="exam_date">
              Exam date
            </label>
            <input id="exam_date" name="exam_date" type="date" className="input" min={tomorrowIso} defaultValue={plan.exam_date} required />
            <label className="label" htmlFor="daily_minutes">
              Study minutes per day
            </label>
            <input
              id="daily_minutes"
              name="daily_minutes"
              type="number"
              className="input"
              min={15}
              max={600}
              step={5}
              defaultValue={plan.daily_minutes}
              required
            />
          </ActionForm>
          <div className="flex flex-col gap-2">
            <ActionForm action={recalculateExamPlan} submitLabel="Recalculate now" className="inline">
              <input type="hidden" name="plan_id" value={plan.id} />
            </ActionForm>
            <ActionForm action={archiveExamPlan} submitLabel="Archive plan" className="inline">
              <input type="hidden" name="plan_id" value={plan.id} />
            </ActionForm>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          The plan also recalculates automatically after every level-check quiz, when you change a status, change your daily
          time, or miss a planned session.
        </p>
      </Card>

      <p className="mb-6 text-sm text-slate-600">
        The normal full-syllabus learning path is always available:{' '}
        <Link href="/student/learn" className="font-semibold text-rose-600 hover:underline">
          open learning path →
        </Link>
      </p>
    </>
  )
}
