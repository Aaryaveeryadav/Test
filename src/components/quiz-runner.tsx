'use client'

import { useState } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface QuizQuestionView {
  id: string
  prompt: string
  options: string[] | null
}

export interface QuizResultView {
  question_id: string
  prompt: string
  given: string
  correct: boolean
  expected: string
  explanation: string
}

export interface QuizSubmitResult {
  score: number
  max_score: number
  pct: number
  results: QuizResultView[]
}

/**
 * Renders a generated quiz (MCQ + short answer), collects answers, and shows
 * the graded result with the expected answer and a one-line explanation.
 * The parent supplies the submit handler (POST /api/learning) and result.
 */
export function QuizRunner({
  questions,
  result,
  submitting,
  onSubmit,
  submitLabel = 'Check my answers'
}: {
  questions: QuizQuestionView[]
  result: QuizSubmitResult | null
  submitting: boolean
  onSubmit: (answers: { question_id: string; value: string }[]) => void
  submitLabel?: string
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const answered = questions.filter((q) => (answers[q.id] ?? '').trim().length > 0).length
  const resultById = new Map((result?.results ?? []).map((r) => [r.question_id, r]))

  return (
    <div className="space-y-4">
      {result ? (
        <div className={cn('rounded-xl p-4 text-sm font-semibold', result.pct >= 70 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>
          Score: {result.score}/{result.max_score} ({result.pct}%)
        </div>
      ) : null}

      <ol className="space-y-4">
        {questions.map((q, qi) => {
          const r = resultById.get(q.id)
          return (
            <li key={q.id} className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-sm font-semibold text-stone-800">
                {qi + 1}. {q.prompt}
              </p>
              {q.options && !result ? (
                <div className="mt-2 space-y-1.5" role="radiogroup" aria-label={`Question ${qi + 1} options`}>
                  {q.options.map((opt, oi) => (
                    <label key={oi} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-100 px-3 py-1.5 text-sm hover:bg-slate-50">
                      <input
                        type="radio"
                        name={`q_${q.id}`}
                        value={String(oi)}
                        checked={answers[q.id] === String(oi)}
                        onChange={() => setAnswers((a) => ({ ...a, [q.id]: String(oi) }))}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              ) : q.options && result && r ? (
                <p className="mt-2 flex items-center gap-2 text-sm">
                  {r.correct ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  )}
                  <span className={r.correct ? 'text-emerald-700' : 'text-rose-700'}>
                    Your answer: {q.options[Number(r.given)] ?? '—'}{r.correct ? ' ✓' : ` — expected: ${r.expected}`}
                  </span>
                </p>
              ) : !q.options && !result ? (
                <textarea
                  aria-label={`Your answer to question ${qi + 1}`}
                  rows={2}
                  value={answers[q.id] ?? ''}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  className="input mt-2 text-sm"
                  placeholder="Answer in one or two sentences…"
                />
              ) : r ? (
                <div className="mt-2 text-sm">
                  <p className={cn('flex items-center gap-2', r.correct ? 'text-emerald-700' : 'text-rose-700')}>
                    {r.correct ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                    Your answer: {r.given || '—'}
                  </p>
                  {!r.correct && r.expected ? (
                    <p className="mt-1 text-xs text-slate-600">
                      Expected: <span className="font-semibold">{r.expected}</span>
                    </p>
                  ) : null}
                </div>
              ) : null}
              {result && r?.explanation ? (
                <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">{r.explanation}</p>
              ) : null}
            </li>
          )
        })}
      </ol>

      {!result ? (
        <button
          type="button"
          onClick={() =>
            onSubmit(questions.map((q) => ({ question_id: q.id, value: answers[q.id] ?? '' })))
          }
          disabled={submitting || answered < questions.length}
          className="btn-primary px-4"
          title={answered < questions.length ? 'Answer every question first' : undefined}
        >
          {submitting ? 'Checking…' : submitLabel}
          {answered < questions.length ? ` (${answered}/${questions.length} answered)` : ''}
        </button>
      ) : null}
    </div>
  )
}
