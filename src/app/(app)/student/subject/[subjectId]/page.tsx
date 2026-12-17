import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { getStudentContext, getSubjectChapters, getTopicOverrideMap } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { computeTopicProgress } from '@/lib/progress'
import { Badge, Card, CardTitle, EmptyState, PageHeader, ProgressBar } from '@/components/ui'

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
  const { data: attempts } = await admin
    .from('practice_attempts')
    .select('topic_id, correct, created_at')
    .eq('student_id', profile.id)
    .eq('subject_id', subjectId)
    .limit(500)

  const topicIds = chapters.flatMap((c) => c.topics.map((t) => t.id))
  const myAttempts = (attempts ?? []).filter((a) => a.topic_id && topicIds.includes(a.topic_id))
  const progress = computeTopicProgress(
    myAttempts.map((a) => ({ topic_id: a.topic_id, correct: a.correct, created_at: a.created_at }))
  )
  const excludedCount = chapters.flatMap((c) => c.topics).filter((t) => overrides.get(t.id) === 'excluded').length

  return (
    <>
      <PageHeader
        title={subject.name}
        subtitle={`${ctx.boardName} · Class ${ctx.grade} · ${ctx.subjects.length} subjects enabled for you`}
      >
        <div className="flex flex-wrap gap-2">
          <Link href={`/student/tutor?subject=${subjectId}`} className="btn-primary">
            Ask the tutor
          </Link>
          <Link href="/student/learn" className="btn-primary">
            Learn a topic
          </Link>
          <Link href={`/student/learn?subject=${subjectId}`} className="btn-secondary">
            Subject mixed test
          </Link>
          <Link href={`/student/practice?subject=${subjectId}`} className="btn-secondary">
            Practice questions
          </Link>
        </div>
      </PageHeader>

      {excludedCount > 0 ? (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Your teacher has excluded {excludedCount} topic{excludedCount > 1 ? 's' : ''} from your syllabus this year —
          they are marked below.
        </p>
      ) : null}

      {chapters.length === 0 ? (
        <EmptyState title="No chapters yet" hint="The platform administrator has not added chapters for this subject." />
      ) : (
        <div className="space-y-4">
          {chapters.map((c) => {
            return (
              <Card key={c.id}>
                <CardTitle
                  right={
                    <Link
                      href={`/student/tutor?subject=${subjectId}&chapter=${c.id}`}
                      className="text-sm font-semibold text-rose-600 hover:underline"
                    >
                      Ask about this chapter →
                    </Link>
                  }
                >
                  Chapter {c.number}: {c.title}
                </CardTitle>
                {c.topics.length === 0 ? (
                  <p className="text-sm text-slate-500">No topics listed for this chapter yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {c.topics.map((t) => {
                      const state = overrides.get(t.id)
                      const p = progress[t.id]?.pct ?? null
                      return (
                        <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 px-3 py-2">
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{t.title}</span>
                          {state === 'emphasized' ? <Badge tone="amber">Teacher: emphasized</Badge> : null}
                          {state === 'excluded' ? <Badge tone="rose">Not in syllabus</Badge> : null}
                          <div className="w-40">
                            <ProgressBar pct={state === 'excluded' ? null : p} />
                          </div>
                          {state !== 'excluded' ? (
                            <Link
                              href={`/student/learn?topic=${t.id}`}
                              className="rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-700"
                            >
                              Learn →
                            </Link>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}
