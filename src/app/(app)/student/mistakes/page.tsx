import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ActionForm } from '@/components/action-form'
import { Badge, Card, CardTitle, EmptyState, PageHeader, StatCard } from '@/components/ui'
import { resolveMistake } from '@/actions/student-actions'
import { formatDate } from '@/lib/utils'

export const metadata = { title: 'Mistake notebook' }

/**
 * Mistake Notebook — every question the student answered incorrectly (level
 * checks, pop quizzes, and self-marked practice misses), kept as a private
 * review set. Shows the expected answer and explanation when available and
 * links back to the topic so the student can re-learn it. Corrected mistakes
 * stay under "Conquered"; re-missing a conquered question reopens it.
 */
export default async function MistakesPage() {
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)

  const admin = createAdminClient()
  const { data: rows } = await admin
    .from('mistake_notebook')
    .select('id, prompt, expected, given, explanation, source, resolved, created_at, subject_id, topic_id')
    .eq('student_id', profile.id)
    .order('updated_at', { ascending: false })
    .limit(200)

  const all = rows ?? []
  const open = all.filter((r) => !r.resolved)
  const conquered = all.filter((r) => r.resolved)
  const subjectName = (id: string | null) => ctx?.subjects.find((s) => s.id === id)?.name ?? null

  const openBySubject = new Map<string | null, typeof open>()
  for (const r of open) {
    const list = openBySubject.get(r.subject_id) ?? []
    list.push(r)
    openBySubject.set(r.subject_id, list)
  }

  return (
    <>
      <PageHeader
        title="Mistake notebook"
        subtitle="Questions you answered wrong — in level checks, pop quizzes, and practice — kept private to you. Revisit them as short review sets until every one is conquered."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="To review" value={open.length} hint="missed at least once" />
        <StatCard label="Conquered" value={conquered.length} hint="answered wrong once — fixed now" />
        <StatCard label="Total saved" value={all.length} hint="only you can see this notebook" />
      </div>

      {all.length === 0 ? (
        <Card className="mt-6">
          <EmptyState
            title="Your notebook is empty 🎉"
            hint="When you miss a question — in a level check, pop quiz, or practice — it lands here with the expected answer and why, so nothing stays a mystery."
          />
        </Card>
      ) : null}

      {[...openBySubject.entries()].map(([subjectId, list]) => (
        <Card key={subjectId ?? 'other'} className="mt-6">
          <CardTitle right={<Badge tone="slate">{list.length}</Badge>}>{subjectName(subjectId) ?? 'General'}</CardTitle>
          <ul className="space-y-3">
            {list.map((r) => (
              <li key={r.id} className="rounded-xl border border-slate-200 p-3">
                <p className="text-sm font-semibold text-stone-800">{r.prompt}</p>
                <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-rose-500">Your answer</span>
                    {r.given || '—'}
                  </p>
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-emerald-600">Expected</span>
                    {r.expected || '—'}
                  </p>
                </div>
                {r.explanation ? (
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">Why</span>
                    {r.explanation}
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  {r.topic_id ? (
                    <Link href={`/student/learn?topic=${r.topic_id}`} className="btn-primary px-3 py-1.5 text-xs">
                      Learn this topic again
                    </Link>
                  ) : null}
                  <span className="text-xs text-slate-400">
                    {r.source === 'pop' ? 'Pop quiz' : 'Level check'} · {formatDate(r.created_at)}
                  </span>
                  <div className="ml-auto">
                    <ActionForm action={resolveMistake} submitLabel="Got it — mark learned" className="inline">
                      <input type="hidden" name="mistake_id" value={r.id} />
                    </ActionForm>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      {conquered.length > 0 ? (
        <Card className="mt-6">
          <CardTitle right={<Badge tone="green">{conquered.length}</Badge>}>Conquered mistakes</CardTitle>
          <p className="mb-2 text-xs text-slate-500">
            You fixed these — they stay here so you can see how far you have come.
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
