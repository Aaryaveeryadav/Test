import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { Badge, Card, CardTitle, EmptyState, PageHeader, StatCard } from '@/components/ui'
import { retestMistake } from '@/actions/student-actions'
import { formatDate } from '@/lib/utils'

export const metadata = { title: 'Mistake notebook' }

/**
 * Mistake Notebook — every question the student answered incorrectly (level
 * checks, pop quizzes, papers, and self-marked practice misses), kept as a
 * private review set. A mistake clears ONLY after the student answers it
 * correctly (server-checked here for keyed questions; a recorded correct
 * attempt on the Practice page for practice questions). Revealing the expected
 * answer or self-marking never clears anything.
 */
export default async function MistakesPage() {
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)

  const admin = createAdminClient()
  const { data: rows } = await admin
    .from('mistake_notebook')
    .select('id, prompt, expected, given, explanation, source, resolved, created_at, subject_id, chapter_id, topic_id, question_id, practice_ref')
    .eq('student_id', profile.id)
    .order('updated_at', { ascending: false })
    .limit(200)

  const all = rows ?? []
  const open = all.filter((r) => !r.resolved)
  const conquered = all.filter((r) => r.resolved)
  const subjectName = (id: string | null) => ctx?.subjects.find((s) => s.id === id)?.name ?? null

  // Keyed questions (pop quizzes / chapter tests / papers): MCQ options for the
  // re-answer form. correct_index is deliberately NOT read here — grading
  // happens on the server only.
  const questionIds = open.filter((r) => r.question_id).map((r) => r.question_id as string)
  const quizById = new Map<string, { options: string[] | null; hasKey: boolean }>()
  if (questionIds.length > 0) {
    const { data: qs } = await admin
      .from('quiz_questions')
      .select('id, options, correct_index, model_answer')
      .in('id', questionIds)
    for (const q of qs ?? []) {
      const opts = Array.isArray(q.options) ? (q.options as string[]).map((o) => String(o)) : null
      quizById.set(q.id, { options: opts && opts.length >= 2 ? opts : null, hasKey: Boolean(q.model_answer) || opts !== null })
    }
  }

  const openBySubject = new Map<string | null, typeof open>()
  for (const r of open) {
    const list = openBySubject.get(r.subject_id) ?? []
    list.push(r)
    openBySubject.set(r.subject_id, list)
  }

  const sourceLabel = (r: (typeof all)[number]) => {
    if (r.source === 'pop') return 'Pop quiz'
    if (r.source === 'quiz') return 'Level check'
    if (r.practice_ref?.startsWith('paper:')) return 'Practice paper'
    if (r.source === 'practice') return 'Practice'
    return 'Question'
  }

  return (
    <>
      <PageHeader
        title="Mistake notebook"
        subtitle="Questions you answered wrong — in level checks, pop quizzes, papers, and practice — kept private to you. A mistake clears only when you answer it correctly; revealing the solution or marking it yourself never clears it."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="To review" value={open.length} hint="missed at least once" />
        <StatCard label="Conquered" value={conquered.length} hint="answered correctly after missing" />
        <StatCard label="Total saved" value={all.length} hint="only you can see this notebook" />
      </div>

      {all.length === 0 ? (
        <Card className="mt-6">
          <EmptyState
            title="Your notebook is empty 🎉"
            hint="When you miss a question — in a level check, pop quiz, paper, or practice — it lands here with the expected answer and why, so nothing stays a mystery."
          />
        </Card>
      ) : null}

      {[...openBySubject.entries()].map(([subjectId, list]) => (
        <Card key={subjectId ?? 'other'} className="mt-6">
          <CardTitle right={<Badge tone="slate">{list.length}</Badge>}>{subjectName(subjectId) ?? 'General'}</CardTitle>
          <ul className="space-y-3">
            {list.map((r) => {
              const quiz = r.question_id ? quizById.get(r.question_id) : undefined
              const mcqOptions = quiz?.options ?? null
              const keyChecked = Boolean(quiz?.hasKey) || Boolean(r.practice_ref?.startsWith('paper:'))
              return (
                <li key={r.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-sm font-semibold text-stone-800">{r.prompt}</p>
                  <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">
                      <span className="block text-xs font-semibold uppercase tracking-wide text-rose-500">Your last answer</span>
                      {r.given || '—'}
                    </p>
                    <details className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
                      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-emerald-600">
                        Expected (reveal — revealing never clears this)
                      </summary>
                      <span className="mt-1.5 block text-sm">{r.expected || 'No key stored — check with your teacher or the tutor.'}</span>
                    </details>
                  </div>
                  {r.explanation ? (
                    <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                      <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">Why</span>
                      {r.explanation}
                    </p>
                  ) : null}

                  {mcqOptions ? (
                    <div className="mt-3">
                      <ActionForm action={retestMistake} submitLabel="Check my answer" variant="secondary" quiet compact>
                        <input type="hidden" name="mistake_id" value={r.id} />
                        <div className="space-y-1.5" role="radiogroup" aria-label="Re-answer this question">
                          {mcqOptions.map((opt, oi) => (
                            <label key={oi} className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                              <input type="radio" name="answer" value={String(oi)} className="h-4 w-4 accent-rose-600" />
                              <span className="min-w-0">{opt}</span>
                            </label>
                          ))}
                        </div>
                      </ActionForm>
                    </div>
                  ) : keyChecked ? (
                    <div className="mt-3">
                      <ActionForm action={retestMistake} submitLabel="Check my answer" variant="secondary" quiet compact>
                        <input type="hidden" name="mistake_id" value={r.id} />
                        <textarea
                          name="answer"
                          rows={2}
                          className="input text-sm"
                          placeholder="Answer in one or two sentences — the notebook clears when it is correct…"
                          aria-label="Your answer"
                        />
                      </ActionForm>
                    </div>
                  ) : (
                    <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      This one has no machine-checkable key on purpose. Re-solve it on the{' '}
                      <Link
                        href={r.subject_id ? `/student/practice?subject=${r.subject_id}` : '/student/practice'}
                        className="font-semibold underline"
                      >
                        Practice page
                      </Link>{' '}
                      and record “I solved it ✅” — a correct recorded attempt is what clears it.
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    {r.topic_id ? (
                      <Link href={`/student/learn?topic=${r.topic_id}`} className="btn-primary px-3 py-1.5 text-xs">
                        Learn this topic again
                      </Link>
                    ) : null}
                    <span className="text-xs text-slate-400">
                      {sourceLabel(r)} · {formatDate(r.created_at)}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      ))}

      {conquered.length > 0 ? (
        <Card className="mt-6">
          <CardTitle right={<Badge tone="green">{conquered.length}</Badge>}>Conquered mistakes</CardTitle>
          <p className="mb-2 text-xs text-slate-500">
            You answered these correctly after missing them — they stay here so you can see how far you have come. Miss one again and
            it reopens automatically.
          </p>
          <ul className="space-y-1">
            {conquered.slice(0, 20).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <span className="text-emerald-600">✓</span>
                <span className="min-w-0 flex-1 truncate">{r.prompt}</span>
                {r.topic_id ? (
                  <Link href={`/student/learn?topic=${r.topic_id}`} className="text-xs font-semibold text-rose-600 hover:underline">
                    Refresh →
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  )
}
