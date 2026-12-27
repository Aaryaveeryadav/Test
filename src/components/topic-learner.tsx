'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, CheckCircle2, Loader2, RefreshCw, Sparkles } from 'lucide-react'
import { QuizRunner, type QuizQuestionView, type QuizSubmitResult } from '@/components/quiz-runner'
import { Badge } from '@/components/ui'
import { Markdown } from '@/components/markdown'
import { cn } from '@/lib/utils'

type Mode = 'topic' | 'chapter_test' | 'subject_test'

interface ProgressInfo {
  level: 'easy' | 'medium' | 'hard' | 'mastered'
  status: 'learning' | 'mastered' | 'needs_review'
  last_score: number | null
}

const LEVEL_STEPS = ['easy', 'medium', 'hard', 'mastered'] as const

async function post(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  let res: Response
  try {
    res = await fetch('/api/learning', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    })
  } catch {
    throw new Error('Could not reach the tutor service — check your internet connection and try again.')
  }
  // A gateway/proxy kill page is not JSON — never let res.json() mask the real
  // problem with a SyntaxError. Surface an actionable message instead.
  let json: Record<string, unknown> | null = null
  try {
    json = (await res.json()) as Record<string, unknown>
  } catch {
    throw new Error(
      res.status >= 500
        ? 'The tutor service is busy or restarting — please try again in a few seconds.'
        : 'Something went wrong. Please try again.'
    )
  }
  if (!res.ok) throw new Error(String(json?.error ?? 'Something went wrong. Please try again.'))
  return json
}

/**
 * The progressive learning flow:
 *   explain (easy) → level check quiz → medium → quiz → hard → quiz → mastered
 * plus chapter tests (all topics mastered) and subject-wide mixed tests.
 * All generation happens server-side against the local model with grounded
 * fallbacks; this component only drives the conversation steps.
 */
export function LearningSession({
  mode,
  topic,
  chapter,
  subject,
  initialProgress,
  threshold = 70,
  testReady,
  remainingTopics
}: {
  mode: Mode
  topic?: { id: string; title: string; description: string | null } | null
  chapter?: { id: string; title: string; number: number } | null
  subject: { id: string; name: string }
  initialProgress?: ProgressInfo | null
  /** Mastery score required to pass a level (from school settings). */
  threshold?: number
  testReady?: boolean
  /** Topics still to master before a chapter test unlocks. */
  remainingTopics?: { id: string; title: string }[]
}) {
  const [level, setLevel] = useState<'easy' | 'medium' | 'hard'>(
    initialProgress?.level === 'medium' || initialProgress?.level === 'hard'
      ? initialProgress.level
      : 'easy'
  )
  const [step, setStep] = useState<'loading' | 'explain' | 'quiz' | 'passed' | 'mastered' | 'blocked'>('loading')
  const [explanation, setExplanation] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [quiz, setQuiz] = useState<{ id: string; questions: QuizQuestionView[] } | null>(null)
  const [result, setResult] = useState<QuizSubmitResult | null>(null)
  const [nextStep, setNextStep] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadExplanation = useCallback(
    async (lv: 'easy' | 'medium' | 'hard', different: boolean) => {
      if (mode !== 'topic' || !topic) return
      setStep('loading')
      setError(null)
      setQuiz(null)
      setResult(null)
      setNextStep(null)
      try {
        const json = await post({ command: 'explain', topic_id: topic.id, level: lv, different })
        setExplanation(String(json.markdown ?? ''))
        setOffline(Boolean(json.offline))
        setStep('explain')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load the explanation.')
        setStep('explain')
        setExplanation(null)
      }
    },
    [mode, topic]
  )

  const startQuiz = useCallback(
    async (lv: 'easy' | 'medium' | 'hard') => {
      setBusy(true)
      setError(null)
      try {
        const payload =
          mode === 'topic' && topic
            ? { command: 'quiz', kind: 'topic', topic_id: topic.id, level: lv }
            : mode === 'chapter_test' && chapter
              ? { command: 'quiz', kind: 'chapter', chapter_id: chapter.id }
              : { command: 'quiz', kind: 'subject', subject_id: subject.id }
        const json = await post(payload)
        setQuiz({ id: String(json.quiz_id), questions: (json.questions ?? []) as QuizQuestionView[] })
        setOffline(Boolean(json.offline))
        setResult(null)
        setStep('quiz')
      } catch (err) {
        // Leave the 'loading' step, or the "Preparing your next step…" spinner
        // keeps spinning forever under the error card (test modes never set a
        // non-loading step on failure). 'explain' renders the error + Retry and
        // nothing else in test modes.
        setStep('explain')
        setError(err instanceof Error ? err.message : 'Could not start the quiz.')
      } finally {
        setBusy(false)
      }
    },
    [mode, topic, chapter, subject.id]
  )

  const submitQuiz = useCallback(
    async (answers: { question_id: string; value: string }[]) => {
      if (!quiz) return
      setBusy(true)
      setError(null)
      try {
        const json = await post({ command: 'submit', quiz_id: quiz.id, answers })
        const r = json as unknown as QuizSubmitResult & { progress?: { level: string; status: string; next_step: string } | null }
        setResult({ score: r.score, max_score: r.max_score, pct: r.pct, results: r.results })
        if (r.progress) {
          setNextStep(r.progress.next_step)
          if (r.progress.next_step === 'level_up') {
            setLevel((r.progress.level as 'easy' | 'medium' | 'hard') ?? level)
            setStep('passed')
          } else if (r.progress.next_step === 'mastered') {
            setStep('mastered')
          } else {
            setStep('passed')
          }
        } else {
          setStep('passed')
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not check the quiz.')
      } finally {
        setBusy(false)
      }
    },
    [quiz, level]
  )

  // Auto-start: topic mode loads the explanation; test modes build the test.
  useEffect(() => {
    if (mode === 'topic' && topic) {
      void loadExplanation(level, false)
    } else if (mode === 'chapter_test') {
      if (testReady) void startQuiz('hard')
      else setStep('blocked')
    } else if (mode === 'subject_test') {
      void startQuiz('hard')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, topic?.id, chapter?.id, subject.id])

  const currentIdx = LEVEL_STEPS.indexOf(step === 'mastered' ? 'mastered' : level)

  return (
    <div className="space-y-4">
      {mode === 'topic' && topic ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">{topic.title}</h2>
            {initialProgress?.status === 'mastered' ? <Badge tone="green">Mastered</Badge> : null}
            {offline ? (
              <span className="flex flex-wrap items-center gap-2">
                <Badge tone="amber">AI model offline — showing approved material, not a full lesson</Badge>
                <button
                  type="button"
                  onClick={() => void loadExplanation(level, false)}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Retry the AI lesson →
                </button>
              </span>
            ) : null}
          </div>
          {topic.description ? <p className="mt-1 text-sm text-slate-500">{topic.description}</p> : null}
          <ol className="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold" aria-label="Mastery ladder">
            {LEVEL_STEPS.map((s, i) => (
              <li key={s} className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'rounded-full px-2.5 py-1 capitalize',
                    i < currentIdx ? 'bg-emerald-100 text-emerald-700' : i === currentIdx ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-500'
                  )}
                >
                  {i < currentIdx ? '✓ ' : ''}
                  {s}
                </span>
                {i < LEVEL_STEPS.length - 1 ? <ArrowRight className="h-3 w-3 text-slate-300" /> : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {mode === 'chapter_test' && chapter ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <h2 className="text-lg font-bold text-slate-900">Chapter test — {chapter.title}</h2>
          <p className="mt-1 text-sm text-slate-500">
            You mastered every topic, so this test mixes questions across the whole chapter. {offline ? 'Local model offline — questions come from approved material.' : ''}
          </p>
        </div>
      ) : null}

      {mode === 'subject_test' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <h2 className="text-lg font-bold text-slate-900">Mixed test — {subject.name}</h2>
          <p className="mt-1 text-sm text-slate-500">Questions are drawn from every enabled topic of this subject.</p>
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          <AlertTriangle className="mr-1 inline h-4 w-4" />
          {error}
          {mode === 'chapter_test' && !testReady ? null : (
            <button type="button" onClick={() => (mode === 'topic' ? void loadExplanation(level, false) : void startQuiz('hard'))} className="ml-2 font-semibold underline">
              Try again
            </button>
          )}
        </div>
      ) : null}

      {step === 'loading' || (busy && step !== 'quiz') ? (
        <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Preparing your next step with the local model — this can take up to a minute…
        </div>
      ) : null}

      {step === 'blocked' ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">
          <p className="font-semibold text-stone-700">The chapter test unlocks when every topic is mastered.</p>
          <p className="mt-1">
            {remainingTopics && remainingTopics.length > 0
              ? `Still to master (${remainingTopics.length}):`
              : 'Go back to the topic list and finish the remaining topics first.'}
          </p>
          {remainingTopics && remainingTopics.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {remainingTopics.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{t.title}</span>
                  <Link href={`/student/learn?topic=${t.id}`} className="text-xs font-semibold text-rose-600 hover:underline">
                    Learn →
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {step === 'explain' && explanation ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="prose-sm max-w-none">
            <Markdown>{explanation}</Markdown>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => void startQuiz(level)} disabled={busy} className="btn-primary">
              <Sparkles className="mr-1.5 inline h-4 w-4" />
              Check my understanding ({level})
            </button>
            <button
              type="button"
              onClick={() => void loadExplanation(level, true)}
              disabled={busy}
              className="btn-secondary"
              title="Explain this differently"
            >
              <RefreshCw className="mr-1.5 inline h-4 w-4" />
              Explain differently
            </button>
          </div>
        </div>
      ) : null}

      {quiz && (step === 'quiz' || step === 'passed' || step === 'mastered') ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="mb-3 text-sm font-semibold text-slate-600">
            {mode === 'topic' ? `Level check — ${level}` : mode === 'chapter_test' ? 'Chapter test' : 'Subject mixed test'}
          </p>
          <QuizRunner questions={quiz.questions} result={result} submitting={busy} onSubmit={(a) => void submitQuiz(a)} />
        </div>
      ) : null}

      {result && (step === 'passed' || step === 'mastered') ? (
        <div
          className={cn(
            'rounded-xl border p-4',
            step === 'mastered' ? 'border-emerald-200 bg-emerald-50' : result.pct >= threshold ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'
          )}
        >
          {step === 'mastered' ? (
            <>
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-5 w-5" /> Topic mastered — all three levels passed!
              </p>
              <p className="mt-1 text-sm text-emerald-700">
                This topic is now marked as mastered. Finish the rest of the chapter to unlock its chapter test.
              </p>
              {chapter ? (
                <Link href={`/student/subject/${subject.id}`} className="btn-primary mt-3 inline-block">
                  Back to chapter topics
                </Link>
              ) : null}
            </>
          ) : result.pct >= threshold ? (
            <>
              <p className="text-sm font-bold text-emerald-800">Level passed ✓ — {result.pct}%</p>
              {nextStep === 'level_up' ? (
                <>
                  <p className="mt-1 text-sm text-emerald-700">Ready for the next level? It goes a bit deeper each time.</p>
                  <button type="button" onClick={() => void loadExplanation(level, false)} disabled={busy} className="btn-primary mt-3">
                    Continue to {level} level
                  </button>
                </>
              ) : (
                <>
                  <p className="mt-1 text-sm text-emerald-700">Good score. You can review the explanations, practise more, or move on.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void startQuiz(level)} disabled={busy} className="btn-secondary">
                      Practise this level again
                    </button>
                    <Link href={`/student/subject/${subject.id}`} className="btn-secondary">
                      Back to topics
                    </Link>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-bold text-amber-900">Not quite yet — {result.pct}% (need {threshold}%+)</p>
              <p className="mt-1 text-sm text-amber-800">
                No problem. Let&apos;s look at this concept from a different angle, then you can try the check again.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => void loadExplanation(level, true)} disabled={busy} className="btn-primary">
                  Explain it differently
                </button>
                <button type="button" onClick={() => void startQuiz(level)} disabled={busy} className="btn-secondary">
                  Retry the check
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
