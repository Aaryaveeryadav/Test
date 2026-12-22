'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { AlertCircle, Clock } from 'lucide-react'
import { submitPaper } from '@/actions/paper-actions'
import type { ActionState } from '@/lib/types'

export interface PaperQuestionView {
  id: string
  position: number
  prompt: string
  options: string[] | null
  marks: number
  marksFromSource: boolean
  sourceLabel: string
  keyLabel: string | null
  autoGradable: boolean
}

/**
 * Timed paper runner — counts down, then submits automatically so a paper is
 * genuinely timed practice (never an official exam). Questions withheld from
 * auto-grading render as clearly-labelled self-checks with no choices.
 */
export function PaperRunner({
  paperId,
  durationMinutes,
  questions
}: {
  paperId: string
  durationMinutes: number
  questions: PaperQuestionView[]
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(submitPaper, {})
  const [secondsLeft, setSecondsLeft] = useState(durationMinutes * 60)
  const [autoSubmitted, setAutoSubmitted] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})

  useEffect(() => {
    if (autoSubmitted || state.error || state.success) return
    const timer = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(timer)
          setAutoSubmitted(true)
          formRef.current?.requestSubmit()
          return 0
        }
        return s - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [autoSubmitted, state.error, state.success])

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')
  const answered = questions.filter((q) => (answers[q.id] ?? '').trim().length > 0).length
  const done = Boolean(state.success || state.error)

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      <input type="hidden" name="paper_id" value={paperId} />

      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm font-semibold ${
          secondsLeft <= 60 ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-stone-200 bg-white text-stone-700'
        }`}
        aria-live="polite"
      >
        <span className="flex items-center gap-2">
          <Clock className="h-4 w-4" aria-hidden="true" />
          Time left: <span className="tabular-nums text-base">{mm}:{ss}</span>
          <span className="text-xs font-medium text-stone-400">· auto-submits at 00:00</span>
        </span>
        <span className="text-xs font-medium text-stone-500">
          {answered}/{questions.length} answered
        </span>
      </div>

      {state.error ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800" role="alert">
          <AlertCircle className="mr-1 inline h-4 w-4" aria-hidden="true" />
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800" role="status">
          {state.success}
        </p>
      ) : null}

      <ol className="space-y-4">
        {questions.map((q) => (
          <li key={q.id} className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-rose-600">Q{q.position}</span>
              <span>{q.sourceLabel}</span>
              <span>
                {q.marks} mark{q.marks === 1 ? '' : 's'}
                {q.marksFromSource ? '' : ' (suggested)'}
              </span>
            </div>
            <p className="mt-2 whitespace-pre-line text-[15px] font-medium leading-relaxed text-slate-800">{q.prompt}</p>
            {q.options && q.autoGradable && !done ? (
              <div className="mt-2.5 space-y-1.5" role="radiogroup" aria-label={`Question ${q.position} options`}>
                {q.options.map((opt, oi) => (
                  <label
                    key={oi}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm transition-colors hover:border-stone-300 hover:bg-slate-50 has-[:checked]:border-rose-300 has-[:checked]:bg-blush-50"
                  >
                    <input
                      type="radio"
                      name={`q_${q.id}`}
                      value={String(oi)}
                      checked={answers[q.id] === String(oi)}
                      onChange={() => setAnswers((a) => ({ ...a, [q.id]: String(oi) }))}
                      className="h-4 w-4 accent-rose-600"
                    />
                    <span className="min-w-0">{opt}</span>
                  </label>
                ))}
              </div>
            ) : !done ? (
              <div className="mt-2.5">
                <textarea
                  aria-label={`Your answer to question ${q.position}`}
                  rows={3}
                  name={`q_${q.id}`}
                  value={answers[q.id] ?? ''}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  className="input text-sm"
                  placeholder={
                    q.autoGradable
                      ? 'Answer in a few sentences…'
                      : 'Self-check question — no answer key, so this is not auto-graded. Solve it honestly and compare with your teacher or the tutor.'
                  }
                />
                {q.keyLabel ? <p className="mt-1 text-xs text-stone-400">{q.keyLabel}</p> : null}
              </div>
            ) : null}
          </li>
        ))}
      </ol>

      {!done ? (
        <button type="submit" disabled={pending} className="btn-primary px-5">
          {pending ? 'Checking…' : 'Submit paper'}
        </button>
      ) : null}
    </form>
  )
}
