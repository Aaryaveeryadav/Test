import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { requireRole } from '@/lib/auth'
import { getSubjectChapters, getTeacherAssignments, getTopicOverrideMap } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'
import { setTopicOverride } from '@/actions/teacher-actions'

export const metadata = { title: 'Topic planning' }

const ACTIONS = [
  { state: 'included', label: 'Include', variant: 'secondary' as const },
  { state: 'emphasized', label: 'Emphasize', variant: 'secondary' as const },
  { state: 'excluded', label: 'Exclude', variant: 'secondary' as const },
  { state: 'reset', label: 'Reset', variant: 'secondary' as const }
]

export default async function TopicsPage({
  searchParams
}: {
  searchParams: Promise<{ a?: string }>
}) {
  const params = await searchParams
  const profile = await requireRole('teacher')
  const assignments = await getTeacherAssignments(profile)

  if (assignments.length === 0) {
    return (
      <>
        <PageHeader title="Topic planning" />
        <EmptyState title="No class assignments yet" hint="Your school administrator needs to assign you to a class and subject first." />
      </>
    )
  }

  const current = assignments.find((a) => a.id === params.a) ?? assignments[0]
  const admin = createAdminClient()
  const [chapters, overrides, pyqRows] = await Promise.all([
    getSubjectChapters(current.subjectId),
    getTopicOverrideMap(current.schoolClassId, current.subjectId),
    // Historical exam evidence: how many uploaded previous-year questions exist
    // per chapter of this subject — shown so teachers set exam priorities from
    // real data (and so students' exam plans stay explainable).
    admin.from('pyqs').select('chapter_id').eq('subject_id', current.subjectId)
  ])
  const pyqByChapter = new Map<string, number>()
  for (const row of pyqRows.data ?? []) {
    if (row.chapter_id) pyqByChapter.set(row.chapter_id, (pyqByChapter.get(row.chapter_id) ?? 0) + 1)
  }

  return (
    <>
      <PageHeader
        title="Topic planning"
        subtitle="Mark topics as included, excluded or emphasized for THIS class only. The master curriculum is never changed."
      />

      <Card className="mb-4">
        <form action="/teacher/topics" method="get" className="flex flex-wrap items-center gap-2">
          <label className="text-sm font-medium text-slate-600" htmlFor="assignment">
            Class &amp; subject:
          </label>
          <select name="a" id="assignment" defaultValue={current.id} className="input max-w-md">
            {assignments.map((a) => (
              <option key={a.id} value={a.id}>
                Class {a.grade} {a.className} {a.section} · {a.subjectName}
              </option>
            ))}
          </select>
          <button type="submit" className="btn-secondary">
            Switch
          </button>
        </form>
      </Card>

      <p className="mb-4 text-sm text-slate-500">
        Click a button to set the state — the badge on the topic updates instantly. Emphasized topics are highlighted to students, hidden-or-shown in their syllabus when excluded/included, and —
        for exam preparation — <strong>raise the priority of those topics in students&apos; exam plans</strong> (shown to
        students as &quot;marked important by your teacher&quot;). Excluded topics are ignored by the tutor and never
        scheduled.
      </p>

      {chapters.length === 0 ? (
        <EmptyState title="No chapters in the master curriculum for this subject yet" />
      ) : (
        <Card>
          <CardTitle right={<Badge tone="slate">{chapters.length} chapters</Badge>}>Chapters &amp; topics</CardTitle>
          <div className="space-y-2.5">
            {chapters.map((c) => {
              const flagged = c.topics.filter((t) => overrides.get(t.id) === 'emphasized').length
              const excluded = c.topics.filter((t) => overrides.get(t.id) === 'excluded').length
              return (
                <details key={c.id} open={flagged > 0 || excluded > 0} className="group rounded-xl border border-stone-200/80">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-stone-400 transition-transform group-open:rotate-90"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 text-sm font-bold text-slate-700">
                      Chapter {c.number}: {c.title}
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">
                      {c.topics.length} topics{flagged ? ` · ${flagged} emphasized` : ''}{excluded ? ` · ${excluded} excluded` : ''}
                      {(pyqByChapter.get(c.id) ?? 0) > 0 ? ` · ${pyqByChapter.get(c.id)} uploaded PYQs` : ''}
                    </span>
                  </summary>
                  <div className="border-t border-stone-100 px-3 py-2.5">
                    {c.topics.length === 0 ? (
                      <p className="text-sm text-slate-500">No topics.</p>
                    ) : (
                      <ul className="space-y-2">
                        {c.topics.map((t) => {
                          const state = overrides.get(t.id)
                          return (
                            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-100 p-2.5">
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <span className="min-w-0 text-sm font-medium text-slate-700">{t.title}</span>
                                {state === 'emphasized' ? <Badge tone="amber">emphasized</Badge> : null}
                                {state === 'excluded' ? <Badge tone="rose">excluded</Badge> : null}
                                {state === 'included' ? <Badge tone="green">included</Badge> : null}
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                {ACTIONS.map((act) => (
                                  <ActionForm
                                    key={act.state}
                                    action={setTopicOverride}
                                    submitLabel={act.label}
                                    variant="secondary"
                                    quiet
                                    compact
                                    className="inline"
                                  >
                                    <input type="hidden" name="school_class_id" value={current.schoolClassId} />
                                    <input type="hidden" name="subject_id" value={current.subjectId} />
                                    <input type="hidden" name="topic_id" value={t.id} />
                                    <input type="hidden" name="state" value={act.state} />
                                  </ActionForm>
                                ))}
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>
                </details>
              )
            })}
          </div>
        </Card>
      )}

      <p className="mt-4 text-sm text-slate-500">
        Need practice material for emphasized topics?{' '}
        <Link href="/teacher/notes" className="font-semibold text-rose-600 hover:underline">
          Add notes and practice questions →
        </Link>
      </p>
    </>
  )
}
