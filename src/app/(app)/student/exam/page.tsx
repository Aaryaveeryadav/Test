import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { createExamPlan } from '@/actions/exam-actions'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'

export const metadata = { title: 'Exam prep' }

function daysUntil(dateIso: string): number {
  return Math.max(0, Math.round((new Date(`${dateIso}T00:00:00Z`).getTime() - Date.now()) / 86_400_000))
}

export default async function ExamPrepHubPage() {
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)
  const admin = createAdminClient()
  const { data: plans } = await admin
    .from('exam_plans')
    .select('id, subject_id, exam_date, daily_minutes, status, created_at, subjects(name)')
    .eq('student_id', profile.id)
    .order('status')
    .order('exam_date')

  const activePlans = (plans ?? []).filter((p) => p.status === 'active')
  const archivedPlans = (plans ?? []).filter((p) => p.status !== 'active')
  const plannedSubjectIds = new Set(activePlans.map((p) => p.subject_id))
  const subjects = (ctx?.subjects ?? []).filter((s) => !plannedSubjectIds.has(s.id))

  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)

  return (
    <>
      <PageHeader
        title="Exam preparation"
        subtitle="Set an exam date, say how much time you have each day, and get an honest day-by-day plan built from your statuses, quiz results, teacher priorities and uploaded previous-year papers."
      />

      {activePlans.length === 0 && subjects.length === 0 ? (
        <EmptyState
          title={ctx && ctx.subjects.length > 0 ? 'All your subjects have plans' : 'No subjects yet'}
          hint={
            ctx && ctx.subjects.length > 0
              ? 'Open a plan below, or archive one to create a new plan for that subject.'
              : 'Once your school adds subjects to your class, you can plan your exam preparation here.'
          }
        />
      ) : null}

      {activePlans.length > 0 ? (
        <div className="mb-6 grid gap-4 md:grid-cols-2">
          {activePlans.map((p) => {
            const subject = (p as unknown as { subjects: { name: string } | null }).subjects?.name ?? 'Subject'
            const days = daysUntil(p.exam_date)
            return (
              <Card key={p.id} className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle>{subject}</CardTitle>
                  <Badge tone={days <= 7 ? 'rose' : days <= 30 ? 'amber' : 'emerald'}>
                    {days === 0 ? 'Exam today' : `${days} day${days === 1 ? '' : 's'} left`}
                  </Badge>
                </div>
                <p className="text-sm text-slate-600">
                  Exam: {p.exam_date} · {p.daily_minutes} min/day planned
                </p>
                <div className="mt-auto flex items-center gap-3">
                  <Link href={`/student/exam/${p.id}`} className="btn-primary px-3 py-1.5 text-sm">
                    Open plan →
                  </Link>
                </div>
              </Card>
            )
          })}
        </div>
      ) : null}

      {subjects.length > 0 ? (
        <Card className="mb-6">
          <CardTitle>New exam plan</CardTitle>
          <p className="mb-3 text-sm text-slate-600">
            One active plan per subject. The plan uses your board/class/{ctx?.academicYear ?? 'year'} curriculum, your recorded quiz results,
            your teacher&apos;s marked-important topics, and questions from papers uploaded by your school.
          </p>
          <ActionForm action={createExamPlan} submitLabel="Create plan" className="max-w-md">
            <label className="label" htmlFor="subject_id">
              Subject *
            </label>
            <select id="subject_id" name="subject_id" className="input" required>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <label className="label" htmlFor="exam_date">
              Exam date *
            </label>
            <input id="exam_date" name="exam_date" type="date" className="input" min={tomorrow} required />
            <label className="label" htmlFor="daily_minutes">
              Study time per day (minutes) *
            </label>
            <input
              id="daily_minutes"
              name="daily_minutes"
              type="number"
              className="input"
              min={15}
              max={600}
              step={5}
              defaultValue={60}
              required
            />
            <p className="text-xs text-slate-400">Be realistic — the plan fits your real daily time, and shows what had to be deferred.</p>
          </ActionForm>
        </Card>
      ) : null}

      {archivedPlans.length > 0 ? (
        <Card>
          <CardTitle>Archived plans</CardTitle>
          <ul className="text-sm text-slate-600">
            {archivedPlans.map((p) => {
              const subject = (p as unknown as { subjects: { name: string } | null }).subjects?.name ?? 'Subject'
              return (
                <li key={p.id}>
                  {subject} — exam was {p.exam_date} ·{' '}
                  <Link href={`/student/exam/${p.id}`} className="text-xs font-semibold text-rose-600 hover:underline">
                    view history
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
      ) : null}
    </>
  )
}
