import Link from 'next/link'
import { CalendarCheck, FileText, ListChecks, RefreshCw, Sparkles, Target } from 'lucide-react'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { buildTodayQueue, type TodayItem } from '@/lib/today'
import { DailyGoal } from '@/components/daily-goal'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'

export const metadata = { title: 'Today' }

const KIND_META: Record<TodayItem['kind'], { label: string; tone: 'rose' | 'indigo' | 'amber' | 'green' | 'slate'; icon: React.ComponentType<{ className?: string }> }> = {
  mistake: { label: 'Clear a mistake', tone: 'rose', icon: FileText },
  plan: { label: 'Exam plan', tone: 'indigo', icon: CalendarCheck },
  revision: { label: 'Spaced revision', tone: 'amber', icon: RefreshCw },
  next: { label: 'Next lesson', tone: 'green', icon: Sparkles },
  practice: { label: 'New practice', tone: 'slate', icon: ListChecks }
}

/**
 * Today — one ordered queue for the day, built only from recorded systems:
 * mistakes to clear (answer-correctly required), today's exam-plan tasks,
 * spaced revision, the single next step, then new practice when real approved
 * questions exist. Nothing is shown without material to back it.
 */
export default async function TodayPage() {
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)
  if (!ctx) {
    return (
      <>
        <PageHeader title="Today" />
        <EmptyState
          title="Your class and subjects are not set up yet"
          hint="Your school administrator needs to enroll you in a class section first."
        />
      </>
    )
  }

  const queue = await buildTodayQueue(profile, ctx)

  return (
    <>
      <PageHeader
        title="Today"
        subtitle={`${ctx.schoolName} · ${ctx.boardName} · ${ctx.className} ${ctx.section} · ${ctx.academicYear}`}
      />

      <Card className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blush-100 text-rose-600">
              <Target className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-serif text-lg font-bold text-stone-900">
                {queue.doneToday} recorded attempt{queue.doneToday === 1 ? '' : 's'} today
              </p>
              <p className="text-xs text-stone-400">
                Pick a realistic goal — the queue is a planning aid, not a score.
                {queue.openMistakes > 0 ? ` ${queue.openMistakes} mistake${queue.openMistakes === 1 ? '' : 's'} waiting to be cleared.` : ''}
              </p>
            </div>
          </div>
          <DailyGoal doneToday={queue.doneToday} lang="en" />
        </div>
      </Card>

      <p className="mb-3 text-sm text-stone-500">
        Ordered by what unlocks the most: clear a mistake → today&apos;s exam-plan tasks → spaced revision → next lesson → new
        practice. Every task shows why it is here.
      </p>

      {queue.items.length === 0 ? (
        <Card>
          <EmptyState
            title="Nothing queued right now"
            hint="No open mistakes, no exam plan for today, and no revision due. Open the learning path to keep going, or create an exam plan."
            action={{ href: '/student/learn', label: 'Open the learning path' }}
          />
        </Card>
      ) : (
        <ol className="space-y-3">
          {queue.items.map((item, i) => {
            const meta = KIND_META[item.kind]
            const Icon = meta.icon
            return (
              <li key={`${item.kind}-${i}`} className="card flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${item.kind === 'mistake' ? 'bg-rose-50 text-rose-600' : 'bg-stone-100 text-stone-500'}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    {item.subjectName ? <span className="text-xs font-semibold text-stone-500">{item.subjectName}</span> : null}
                    <span className="text-xs text-stone-400">≈ {item.estMinutes} min (estimate)</span>
                  </div>
                  <p className="mt-1.5 font-medium text-stone-800">{item.title}</p>
                  <p className="text-xs text-stone-500">Why this: {item.reason}</p>
                </div>
                <Link href={item.href} className="btn-secondary shrink-0 self-start px-4 sm:self-center">
                  {item.cta} →
                </Link>
              </li>
            )
          })}
        </ol>
      )}

      {queue.notes.length > 0 ? (
        <ul className="mt-4 space-y-1.5">
          {queue.notes.map((n) => (
            <li key={n} className="rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-500">
              {n}
            </li>
          ))}
        </ul>
      ) : null}

      {queue.planSubjects.length > 0 ? (
        <p className="mt-4 text-xs text-stone-400">
          Exam-plan tasks come from your plan{queue.planSubjects.length === 1 ? '' : 's'} for {queue.planSubjects.join(', ')} — see{' '}
          <Link href="/student/exam" className="font-semibold text-rose-600 hover:underline">
            Exam prep
          </Link>
          .
        </p>
      ) : null}
    </>
  )
}
