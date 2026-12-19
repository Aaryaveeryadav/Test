import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getStudentContext, getSubjectChapters, getSchoolSettings } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { createPaper } from '@/actions/paper-actions'
import { PAPER_DIFFICULTY_LABEL, PAPER_DISCLAIMER } from '@/lib/paper'
import { Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui'
import { formatDateTime } from '@/lib/utils'

export const metadata = { title: 'Practice paper' }

/**
 * Board-aware practice paper builder. "Board-aware" comes from the student's
 * OWN class section: the paper is assembled from that board's enabled subjects
 * and chapters, using board PYQ marks where the uploaded paper lists them.
 * No board paper-pattern table exists in Sahayak, so NO weightage or section
 * pattern is invented — questions, marks and types come from the sources.
 */
export default async function PaperBuilderPage() {
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)
  if (!ctx || ctx.subjects.length === 0) {
    return (
      <>
        <PageHeader title="Practice paper" />
        <EmptyState title="No subjects enabled yet" hint="Your school admin needs to add subjects to your class section." />
      </>
    )
  }

  const admin = createAdminClient()
  const subjectId = ctx.subjects[0].id
  const chapters = await getSubjectChapters(subjectId)
  await getSchoolSettings(ctx.schoolId)

  const { data: papers } = await admin
    .from('practice_papers')
    .select('id, title, subject_id, status, total_marks, max_score, score, duration_minutes, ai_question_count, created_at, completed_at, subjects(name)')
    .eq('student_id', profile.id)
    .order('created_at', { ascending: false })
    .limit(20)
  const subjectNameOf = (id: string) => ctx.subjects.find((s) => s.id === id)?.name ?? ''

  const active = (papers ?? []).filter((p) => p.status === 'active')
  const completed = (papers ?? []).filter((p) => p.status === 'completed')

  return (
    <>
      <PageHeader
        title="Practice paper"
        subtitle={`Build a timed practice paper from your ${ctx.boardName} ${ctx.className} syllabus. Teacher-approved questions come first; AI fill is optional and always labelled.`}
      />

      <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{PAPER_DISCLAIMER}</p>

      <Card className="mb-6">
        <CardTitle>New paper</CardTitle>
        <ActionForm action={createPaper} submitLabel="Build paper">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="paper-subject">
                Subject (your class section&apos;s subjects)
              </label>
              <select id="paper-subject" name="subject_id" className="input" defaultValue={subjectId}>
                {ctx.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="paper-count">
                Questions
              </label>
              <select id="paper-count" name="count" className="input" defaultValue="8">
                <option value="5">5 questions</option>
                <option value="8">8 questions</option>
                <option value="10">10 questions</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="paper-duration">
                Duration (timed — auto-submits)
              </label>
              <select id="paper-duration" name="duration" className="input" defaultValue="30">
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="paper-difficulty">
                Difficulty
              </label>
              <select id="paper-difficulty" name="difficulty" className="input" defaultValue="mixed">
                {Object.entries(PAPER_DIFFICULTY_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-stone-400">Difficulty applies to AI-generated practice only — board questions keep their original level.</p>
            </div>
          </div>

          <fieldset className="mt-4">
            <legend className="label">Chapters</legend>
            {chapters.length === 0 ? (
              <p className="text-sm text-stone-500">No chapters configured for this subject yet.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {chapters.map((c) => (
                  <label key={c.id} className="flex items-start gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm">
                    <input type="checkbox" name="chapter_ids" value={c.id} className="mt-0.5 h-4 w-4 accent-rose-600" />
                    <span>
                      <span className="font-medium text-stone-800">
                        Ch {c.number}. {c.title}
                      </span>
                      <span className="block text-xs text-stone-400">{c.topics.length} topics</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <label className="mt-4 flex items-start gap-2 text-sm text-stone-700">
            <input type="checkbox" name="include_ai" defaultChecked className="mt-0.5 h-4 w-4 accent-rose-600" />
            <span>
              Fill any remaining slots with AI-generated practice (local model, tied to approved material, labelled
              &ldquo;AI-generated practice&rdquo;). If the model is offline or no approved questions exist, the paper simply
              says so — nothing is invented.
            </span>
          </label>
        </ActionForm>
      </Card>

      {active.length > 0 ? (
        <Card className="mb-6">
          <CardTitle>Papers waiting to be taken</CardTitle>
          <ul className="space-y-2">
            {active.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 p-3">
                <div className="min-w-0">
                  <p className="font-medium text-stone-800">{p.title}</p>
                  <p className="text-xs text-stone-400">
                    {p.total_marks} marks (suggested) · {p.duration_minutes} min · created {formatDateTime(p.created_at)}
                    {p.ai_question_count > 0 ? ` · includes ${p.ai_question_count} AI-labelled question${p.ai_question_count === 1 ? '' : 's'}` : ''}
                  </p>
                </div>
                <Link href={`/student/paper/${p.id}`} className="btn-primary px-4 py-1.5 text-sm">
                  Take the paper →
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <CardTitle right={<Badge tone="slate">{completed.length}</Badge>}>Completed papers</CardTitle>
        {completed.length === 0 ? (
          <p className="text-sm text-stone-500">Take your first paper — results are broken down by topic and misses go to your mistake notebook.</p>
        ) : (
          <ul className="space-y-2">
            {completed.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 p-3">
                <div className="min-w-0">
                  <p className="font-medium text-stone-800">{p.title}</p>
                  <p className="text-xs text-stone-400">
                    {subjectNameOf(p.subject_id)} · auto-checked {p.score}/{p.max_score ?? '—'} · {formatDateTime(p.completed_at ?? p.created_at)}
                  </p>
                </div>
                <Link href={`/student/paper/${p.id}`} className="btn-secondary px-3 py-1.5 text-sm">
                  Review →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
