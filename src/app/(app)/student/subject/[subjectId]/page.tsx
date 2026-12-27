import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { requireRole } from '@/lib/auth'
import { getStudentContext, getSubjectChapters, getTopicOverrideMap } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ladderPct } from '@/lib/progress'
import { Badge, EmptyState, PageHeader, ProgressBar } from '@/components/ui'

export const metadata = { title: 'Subject' }

export default async function SubjectPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = await params
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)
  const subject = ctx?.subjects.find((s) => s.id === subjectId)
  if (!ctx || !subject) notFound()

  const [chapters, overrides] = await Promise.all([
    getSubjectChapters(subjectId),
    getTopicOverrideMap(ctx.schoolClassId, subjectId)
  ])

  const admin = createAdminClient()
  // One canonical progress definition: the mastery ladder (topic_progress) —
  // exactly what the learning path, dashboard and chapter-test gating use.
  // (Raw practice-attempt accuracy remains a separate, clearly-labelled
  // metric on the teacher dashboard; it is not mixed into these numbers.)
  const topicIds = chapters.flatMap((c) => c.topics.map((t) => t.id))
  const { data: ladderRows } = await admin
    .from('topic_progress')
    .select('topic_id, level, status')
    .eq('student_id', profile.id)
    .in('topic_id', topicIds.length > 0 ? topicIds : ['00000000-0000-0000-0000-000000000000'])
    .limit(1000)
  const ladder = new Map(((ladderRows ?? []) as { topic_id: string; level: string; status: string }[]).map((r) => [r.topic_id, r]))
  const excludedCount = chapters.flatMap((c) => c.topics).filter((t) => overrides.get(t.id) === 'excluded').length
  const activeTopics = chapters.flatMap((c) => c.topics).filter((t) => overrides.get(t.id) !== 'excluded').length

  return (
    <>
      <PageHeader title={subject.name}>
        {/* Scope shown once, right under the title — board · class · academic year */}
        <p className="mt-1 text-sm text-slate-500">
          {ctx.boardName} · Class {ctx.grade} · {ctx.academicYear}
        </p>
        {activeTopics > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href={`/student/tutor?subject=${subjectId}`} className="btn-primary">
              Ask the tutor
            </Link>
            <Link href={`/student/learn?pick=${subjectId}`} className="btn-secondary">
              Learn a topic
            </Link>
            <Link href={`/student/learn?subject=${subjectId}`} className="btn-secondary">
              Subject mixed test
            </Link>
            <Link href={`/student/practice?subject=${subjectId}`} className="btn-secondary">
              Practice questions
            </Link>
          </div>
        ) : (
          <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">Approved curriculum hasn&apos;t been added for this subject yet.</p>
            <p className="mt-1">
              Lessons, level checks, practice and the tutor unlock once chapters and topics are reviewed and published
              from approved study material.{' '}
              <Link href="/student/syllabus" className="font-semibold underline">
                See the syllabus page
              </Link>{' '}
              for what is published so far.
            </p>
          </div>
        )}
      </PageHeader>

      {excludedCount > 0 ? (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Your teacher has excluded {excludedCount} topic{excludedCount > 1 ? 's' : ''} from your syllabus this year —
          they are marked below.
        </p>
      ) : null}

      {chapters.length === 0 ? (
        <EmptyState
          title="No chapters yet"
          hint="The platform administrator has not added chapters for this subject — approved study material must be reviewed and published first."
          action={{ href: '/student/syllabus', label: 'Open the syllabus page' }}
        />
      ) : (
        <div className="space-y-2.5">
          {chapters.map((c) => {
            const started = c.topics.filter((t) => overrides.get(t.id) !== 'excluded' && ladder.has(t.id)).length
            const open = started > 0 || c.topics.length === 0
            return (
              <details key={c.id} open={open} className="group rounded-xl border border-stone-200/80 bg-white">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-stone-400 transition-transform group-open:rotate-90"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 text-sm font-bold text-slate-700">
                    Chapter {c.number}: {c.title}
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">
                    {started}/{c.topics.length} started
                  </span>
                </summary>
                <div className="border-t border-stone-100 px-3 pb-3 pt-2.5">
                  {c.topics.length === 0 ? (
                    <p className="text-sm text-slate-500">No topics listed for this chapter yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {c.topics.map((t) => {
                        const state = overrides.get(t.id)
                        const p = ladderPct(ladder.get(t.id))
                        return (
                          <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-100 px-3 py-2">
                            <span className="min-w-0 flex-1 text-sm font-medium text-slate-700">{t.title}</span>
                            {state === 'emphasized' ? <Badge tone="amber">Teacher: emphasized</Badge> : null}
                            {state === 'excluded' ? <Badge tone="rose">Not in syllabus</Badge> : null}
                            <div className="w-40 min-w-[10rem]">
                              <ProgressBar pct={state === 'excluded' ? null : p} />
                            </div>
                            {state !== 'excluded' ? (
                              <Link href={`/student/learn?topic=${t.id}`} className="pill-soft">
                                Learn →
                              </Link>
                            ) : null}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                  <div className="mt-3 border-t border-stone-100 pt-2.5">
                    <Link
                      href={`/student/tutor?subject=${subjectId}&chapter=${c.id}`}
                      className="text-sm font-semibold text-rose-600 hover:underline"
                    >
                      Ask about this chapter →
                    </Link>
                  </div>
                </div>
              </details>
            )
          })}
        </div>
      )}
    </>
  )
}
