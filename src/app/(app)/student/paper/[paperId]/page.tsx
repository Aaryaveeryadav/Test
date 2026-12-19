import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { getStudentContext } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { PaperRunner, type PaperQuestionView } from '@/components/paper-runner'
import { AnswerKeyBadge, QuestionSourceBadge } from '@/components/question-quality'
import { answerKeyLabel, paperQualityLabel, PAPER_DISCLAIMER, type PaperSourceType } from '@/lib/paper'
import { Badge, Card, CardTitle, EmptyState, PageHeader, ProgressBar } from '@/components/ui'
import { formatDateTime, stripDemoSuffix } from '@/lib/utils'

export const metadata = { title: 'Practice paper' }

interface BreakdownRow {
  topicId: string | null
  topicTitle: string
  correct: number
  total: number
  marksScored: number
  marksTotal: number
}

export default async function PaperPage({ params }: { params: Promise<{ paperId: string }> }) {
  const { paperId } = await params
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)

  const admin = createAdminClient()
  const { data: paper } = await admin
    .from('practice_papers')
    .select(
      'id, student_id, subject_id, title, status, duration_minutes, total_marks, score, max_score, difficulty, include_ai, ai_question_count, topic_breakdown, created_at, completed_at, subjects(name)'
    )
    .eq('id', paperId)
    .maybeSingle()
  if (!paper || paper.student_id !== profile.id) notFound()
  const subjectName = (paper.subjects as unknown as { name: string } | null)?.name ?? ''
  if (ctx && !ctx.subjects.some((s) => s.id === paper.subject_id)) {
    return (
      <>
        <PageHeader title="Practice paper" />
        <EmptyState title="This subject is not enabled for your class section." />
      </>
    )
  }

  const { data: questions } = await admin
    .from('practice_paper_questions')
    .select('id, position, source_type, prompt, options, correct_index, marks, answer_key_status, auto_gradable, model_answer, explanation, topic_id, flag_status')
    .eq('paper_id', paper.id)
    .order('position')
  const views: PaperQuestionView[] = (questions ?? []).map((q) => ({
    id: q.id,
    position: q.position,
    prompt: stripDemoSuffix(q.prompt),
    options: Array.isArray(q.options) ? (q.options as string[]) : null,
    marks: q.marks,
    marksFromSource: q.source_type === 'pyq',
    sourceLabel: paperQualityLabel({ sourceType: q.source_type as PaperSourceType, provenance: null }),
    keyLabel: answerKeyLabel(q.answer_key_status as 'none' | 'source_paper' | 'ai_generated' | 'teacher_key'),
    autoGradable: q.auto_gradable
  }))

  const completed = paper.status === 'completed'
  const breakdown = (paper.topic_breakdown ?? []) as BreakdownRow[]

  return (
    <>
      <PageHeader
        title={paper.title}
        subtitle={`${subjectName} · ${paper.duration_minutes} min · ${paper.total_marks} marks (suggested) · built ${formatDateTime(paper.created_at)}`}
      >
        <Badge tone={completed ? 'green' : 'indigo'}>{completed ? 'Completed' : 'Ready to take'}</Badge>
      </PageHeader>

      <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{PAPER_DISCLAIMER}</p>

      {!completed ? (
        <>
          <p className="mb-4 text-sm text-stone-500">
            Answer what you can — the timer auto-submits. Auto-checked questions record attempts; misses go to your mistake
            notebook and questions without a usable answer key are self-check (not auto-graded, by design).
          </p>
          <PaperRunner paperId={paper.id} durationMinutes={paper.duration_minutes} questions={views} />
        </>
      ) : (
        <>
          <Card className="mb-4">
            <CardTitle
              right={
                <span className="text-sm font-bold text-stone-700">
                  Auto-checked: {paper.score ?? 0}/{paper.max_score ?? 0}
                </span>
              }
            >
              Results by topic
            </CardTitle>
            {paper.ai_question_count > 0 ? (
              <p className="mb-2 text-xs text-stone-400">
                {paper.ai_question_count} question{paper.ai_question_count === 1 ? ' was' : 's were'} AI-generated practice (labelled in the list below, unverified keys).
              </p>
            ) : null}
            {breakdown.length === 0 ? (
              <p className="text-sm text-stone-500">No per-topic data for this paper.</p>
            ) : (
              <ul className="space-y-3">
                {breakdown.map((row) => {
                  const pct = row.marksTotal > 0 ? Math.round((row.marksScored / row.marksTotal) * 100) : null
                  return (
                    <li key={row.topicId ?? 'general'}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-stone-700">{row.topicTitle}</span>
                        <span className="text-xs text-stone-500">
                          {row.correct}/{row.total} correct · {row.marksScored}/{row.marksTotal} marks
                        </span>
                      </div>
                      <div className="mt-1.5">
                        <ProgressBar pct={pct} />
                      </div>
                      {pct !== null && pct < 60 && row.topicId ? (
                        <Link href={`/student/learn?topic=${row.topicId}`} className="mt-1 inline-block text-xs font-semibold text-rose-600 hover:underline">
                          Revise this topic →
                        </Link>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="mt-3 text-xs text-stone-400">
              Missed checked questions are in your{' '}
              <Link href="/student/mistakes" className="font-semibold text-rose-600 hover:underline">
                mistake notebook
              </Link>{' '}
              — they clear only when you answer them correctly there.
            </p>
          </Card>

          <Card>
            <CardTitle>Paper review (answer keys now visible)</CardTitle>
            <ol className="space-y-4">
              {views.map((q, i) => {
                const row = questions?.[i]
                return (
                  <li key={q.id} className="rounded-xl border border-stone-200 bg-white p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <QuestionSourceBadge sourceType={(row?.source_type ?? 'ai') as 'pyq' | 'teacher_question' | 'ai'} />
                      {row?.flag_status === 'flagged' ? <Badge tone="rose">Needs review</Badge> : null}
                      <span className="text-xs text-stone-400">
                        {q.marks} mark{q.marks === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-[15px] font-medium leading-relaxed text-slate-800">{q.prompt}</p>
                    {q.options ? (
                      <ul className="mt-2 space-y-1 text-sm text-slate-600">
                        {(q.options as string[]).map((opt, oi) => (
                          <li key={oi} className={row?.correct_index === oi ? 'font-semibold text-emerald-700' : ''}>
                            {String.fromCharCode(65 + oi)}. {opt}
                            {row?.correct_index === oi ? ' ✓' : ''}
                          </li>
                        ))}
                      </ul>
                    ) : row?.model_answer ? (
                      <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                        <span className="block text-xs font-semibold uppercase tracking-wide text-emerald-600">Answer key</span>
                        {row.model_answer}
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-stone-400">No answer key — check with your teacher or the tutor.</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <AnswerKeyBadge status={(row?.answer_key_status ?? 'none') as 'none' | 'source_paper' | 'ai_generated' | 'teacher_key'} autoGradable={Boolean(row?.auto_gradable)} />
                      {row?.explanation ? <span className="text-xs text-stone-500">Why: {row.explanation}</span> : null}
                    </div>
                  </li>
                )
              })}
            </ol>
          </Card>
        </>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/student/paper" className="btn-secondary">
          ← All papers
        </Link>
        <Link href="/student/practice" className="btn-secondary">
          Open practice page
        </Link>
      </div>
    </>
  )
}
