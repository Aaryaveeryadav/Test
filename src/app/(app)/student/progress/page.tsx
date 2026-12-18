import Link from 'next/link'
import { requireRole } from '@/lib/auth'
import { getStudentContext, getSchoolSettings, getSubjectChapters, getTopicOverrideMap } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { computeTopicProgress } from '@/lib/progress'
import { Badge, Card, CardTitle, DisclaimerNote, EmptyState, MasteryBadge, PageHeader, ProgressBar, StatCard, Th, Td } from '@/components/ui'
import { formatDate, formatDateTime } from '@/lib/utils'

export const metadata = { title: 'My progress' }

const LEVEL_LABEL: Record<string, string> = {
  easy: 'Level: easy',
  medium: 'Level: medium',
  hard: 'Level: hard',
  mastered: 'Mastered'
}

interface DeadlineRow {
  topic_id: string
  due_at: string
  topic: string
  chapter: string | null
  subject_id: string
}

export default async function ProgressPage() {
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)
  if (!ctx) {
    return (
      <>
        <PageHeader title="My progress" />
        <EmptyState title="No study context yet" hint="Join a school class or use the open-access section to start learning." />
      </>
    )
  }
  const settings = await getSchoolSettings(ctx.schoolId)
  const admin = createAdminClient()

  const subjectIds = ctx.subjects.map((s) => s.id)
  const placeholder = subjectIds.length > 0 ? subjectIds : ['00000000-0000-0000-0000-000000000000']

  const [{ data: attempts }, { data: progressRows }, { data: deadlineRows }, { data: quizRows }] = await Promise.all([
    admin
      .from('practice_attempts')
      .select('subject_id, topic_id, correct, created_at')
      .eq('student_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(1000),
    admin
      .from('topic_progress')
      .select('topic_id, level, status, last_score, quiz_attempts, updated_at')
      .eq('student_id', profile.id)
      .limit(2000),
    admin
      .from('topic_deadlines')
      .select('topic_id, due_at, subject_id, topics(title, chapters(number, title))')
      .eq('school_class_id', ctx.schoolClassId)
      .order('due_at')
      .limit(200),
    admin
      .from('quizzes')
      .select('id, kind, subject_id, level, score, max_score, completed_at')
      .eq('student_id', profile.id)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false })
      .limit(15)
  ])

  const progressMap = new Map<string, { level: string; status: string; last_score: number | null }>(
    ((progressRows ?? []) as { topic_id: string; level: string; status: string; last_score: number | null }[]).map((p) => [
      p.topic_id,
      p
    ])
  )

  const mastered = (progressRows ?? []).filter((p) => p.status === 'mastered').length
  const needsReview = (progressRows ?? []).filter((p) => p.status === 'needs_review').length
  const inProgress = (progressRows ?? []).filter((p) => p.status === 'learning').length

  // Deadlines: upcoming and overdue, excluding already-mastered topics.
  const now = Date.now()
  const deadlines: DeadlineRow[] = (deadlineRows ?? [])
    .map((d) => {
      const t = d.topics as unknown as { title: string; chapters: { number: number; title: string } | null } | null
      return {
        topic_id: d.topic_id,
        due_at: d.due_at,
        subject_id: d.subject_id,
        topic: t?.title ?? 'Topic',
        chapter: t?.chapters ? `Ch ${t.chapters.number}. ${t.chapters.title}` : null
      }
    })
    .filter((d) => ctx.subjects.some((s) => s.id === d.subject_id))
  const overdue = deadlines.filter((d) => new Date(d.due_at).getTime() < now && progressMap.get(d.topic_id)?.status !== 'mastered')
  const upcoming = deadlines
    .filter((d) => new Date(d.due_at).getTime() >= now && progressMap.get(d.topic_id)?.status !== 'mastered')
    .slice(0, 6)

  // Per-subject blocks (chapters, topics, mastery ladder + practice bars)
  const bySubject = new Map<string, { topic_id: string | null; correct: boolean; created_at: string }[]>()
  for (const a of attempts ?? []) bySubject.set(a.subject_id, [...(bySubject.get(a.subject_id) ?? []), a])

  const subjectBlocks = await Promise.all(
    ctx.subjects.map(async (s) => {
      const [chapters, overrides] = await Promise.all([
        getSubjectChapters(s.id),
        getTopicOverrideMap(ctx.schoolClassId, s.id)
      ])
      const progress = computeTopicProgress(bySubject.get(s.id) ?? [])
      const topicIds = chapters.flatMap((c) => c.topics.map((t) => t.id)).filter((id) => overrides.get(id) !== 'excluded')
      const masteredHere = topicIds.filter((id) => progressMap.get(id)?.status === 'mastered').length
      return { subject: s, chapters, overrides, progress, total: topicIds.length, masteredHere }
    })
  )

  const totalAttempts = (attempts ?? []).length
  const totalCorrect = (attempts ?? []).filter((a) => a.correct).length

  // Strengths & focus areas (estimate from recorded results only)
  const subjectAverages = subjectBlocks
    .map(({ subject, progress }) => {
      const values = Object.values(progress).filter((v) => v.attempts > 0 && v.pct !== null)
      const avg = values.length ? Math.round(values.reduce((sum, v) => sum + (v.pct ?? 0), 0) / values.length) : null
      return { name: subject.name, avg }
    })
    .filter((s) => s.avg !== null)
    .sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0))
  const strongest = subjectAverages[0] ?? null

  const weaknesses = (progressRows ?? [])
    .filter((p) => p.status === 'needs_review')
    .slice(0, 6)
  const weaknessTitles = new Map<string, string>()
  for (const block of subjectBlocks) {
    for (const c of block.chapters) for (const t of c.topics) weaknessTitles.set(t.id, t.title)
  }

  const KIND_LABEL: Record<string, string> = {
    topic: 'Level check',
    pop: 'Pop quiz',
    chapter: 'Chapter test',
    subject: 'Subject test'
  }

  return (
    <>
      <PageHeader
        title="My progress"
        subtitle={`${mastered} mastered · ${inProgress} in progress · ${needsReview} to review — based on ${totalAttempts} recorded attempt${totalAttempts === 1 ? '' : 's'} from quizzes, practice and assignments (never from chats)`}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Topics mastered" value={mastered} hint={`mastery bar: ${settings.mastery_threshold}% per level`} />
        <StatCard label="In progress" value={inProgress} hint="climbing the easy → hard ladder" />
        <StatCard label="To review" value={needsReview} hint="quiz missed the bar — revise & retry" />
        <StatCard label="Overall accuracy" value={totalAttempts ? `${Math.round((totalCorrect / totalAttempts) * 100)}%` : '—'} hint={`${totalCorrect}/${totalAttempts} correct`} />
      </div>

      {overdue.length > 0 || upcoming.length > 0 ? (
        <Card className="mt-6">
          <CardTitle>Deadlines from your teachers</CardTitle>
          {overdue.length > 0 ? (
            <div className="mb-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-rose-500">Overdue</p>
              <ul className="space-y-1">
                {overdue.slice(0, 6).map((d) => (
                  <li key={d.topic_id} className="flex flex-wrap items-center gap-2 rounded-lg bg-rose-50 px-3 py-1.5 text-sm">
                    <span className="font-medium text-rose-800">{d.topic}</span>
                    <span className="text-xs text-rose-600">{d.chapter ?? ''} · due {formatDateTime(d.due_at)}</span>
                    <Link href={`/student/learn?topic=${d.topic_id}`} className="ml-auto rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">
                      Catch up →
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {upcoming.length > 0 ? (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Coming up</p>
              <ul className="space-y-1">
                {upcoming.map((d) => (
                  <li key={d.topic_id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm">
                    <span className="font-medium text-slate-700">{d.topic}</span>
                    <span className="text-xs text-slate-500">{d.chapter ?? ''} · due {formatDateTime(d.due_at)}</span>
                    <Link href={`/student/learn?topic=${d.topic_id}`} className="ml-auto text-xs font-semibold text-rose-600 hover:underline">
                      Start now →
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      ) : null}

      {subjectBlocks.map(({ subject, chapters, overrides, progress, total, masteredHere }) => (
        <Card key={subject.id} className="mt-6">
          <CardTitle
            right={
              <div className="flex items-center gap-2">
                <Badge tone={masteredHere === total && total > 0 ? 'green' : 'slate'}>
                  {masteredHere}/{total} mastered
                </Badge>
                <Link href={`/student/learn`} className="text-sm font-semibold text-rose-600 hover:underline">
                  Learning path →
                </Link>
              </div>
            }
          >
            {subject.name}
          </CardTitle>
          <div className="space-y-3">
            {chapters.map((c) => {
              const activeTopics = c.topics.filter((t) => overrides.get(t.id) !== 'excluded')
              const allMastered = activeTopics.length > 0 && activeTopics.every((t) => progressMap.get(t.id)?.status === 'mastered')
              return (
                <div key={c.id}>
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-700">
                      Ch {c.number}. {c.title}
                    </p>
                    {allMastered ? (
                      <Link
                        href={`/student/learn?chapter=${c.id}`}
                        className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        Chapter test unlocked →
                      </Link>
                    ) : null}
                  </div>
                  <ul className="space-y-1.5">
                    {c.topics.map((t) => {
                      const state = overrides.get(t.id)
                      const tp = progressMap.get(t.id)
                      const p = progress[t.id]?.pct ?? null
                      const attemptsN = progress[t.id]?.attempts ?? 0
                      return (
                        <li key={t.id} className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="min-w-0 flex-1 truncate text-slate-600">{t.title}</span>
                          {state === 'excluded' ? <span className="text-xs text-rose-500">not in syllabus</span> : null}
                          {tp ? <Badge tone="slate">{LEVEL_LABEL[tp.level] ?? tp.level}</Badge> : null}
                          <span className="text-xs text-slate-400">
                            {attemptsN} attempt{attemptsN === 1 ? '' : 's'}
                          </span>
                          <div className="w-28">
                            <ProgressBar pct={state === 'excluded' ? null : p} />
                          </div>
                          <MasteryBadge pct={state === 'excluded' ? null : p} />
                          {state !== 'excluded' ? (
                            <Link href={`/student/learn?topic=${t.id}`} className="text-xs font-semibold text-rose-600 hover:underline">
                              {tp ? 'Continue' : 'Learn'} →
                            </Link>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
            {chapters.length === 0 ? <p className="text-sm text-slate-500">No chapters yet.</p> : null}
          </div>
        </Card>
      ))}

      {(quizRows ?? []).length > 0 ? (
        <Card className="mt-6">
          <CardTitle>Recent quiz &amp; test results</CardTitle>
          <div className="table-wrap">
            <table className="w-full min-w-[480px]">
              <thead>
                <tr>
                  <Th>Kind</Th>
                  <Th>Subject</Th>
                  <Th>Level</Th>
                  <Th>Score</Th>
                  <Th>When</Th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(quizRows ?? []).map((q) => (
                  <tr key={q.id}>
                    <Td className="font-medium">{KIND_LABEL[q.kind] ?? q.kind}</Td>
                    <Td>{ctx.subjects.find((s) => s.id === q.subject_id)?.name ?? '—'}</Td>
                    <Td>{q.level ?? '—'}</Td>
                    <Td>
                      <span className={q.max_score && q.score !== null && (q.score / q.max_score) * 100 >= settings.mastery_threshold ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                        {q.score ?? 0}/{q.max_score ?? 0}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-slate-500">{q.completed_at ? formatDate(q.completed_at) : '—'}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {(strongest || weaknesses.length > 0) ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {strongest ? (
            <Card>
              <CardTitle>Strongest subject (so far)</CardTitle>
              <p className="text-sm text-slate-600">
                <strong>{strongest.name}</strong> — {strongest.avg}% average on recorded attempts. Keep practising to stay sharp.
              </p>
              {subjectAverages.length > 1 ? (
                <ul className="mt-3 space-y-2">
                  {subjectAverages.map((s) => (
                    <li key={s.name} className="flex items-center gap-2 text-sm">
                      <span className="w-28 truncate text-slate-600">{s.name}</span>
                      <div className="w-40">
                        <ProgressBar pct={s.avg} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>
          ) : null}
          {weaknesses.length > 0 ? (
            <Card>
              <CardTitle>Revisit these topics</CardTitle>
              <p className="mb-2 text-xs text-slate-500">
                Quiz checks that missed the mastery bar — the tutor will explain these differently when you retry.
              </p>
              <ul className="space-y-1">
                {weaknesses.map((w) => (
                  <li key={w.topic_id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate text-slate-700">{weaknessTitles.get(w.topic_id) ?? 'Topic'}</span>
                    {w.last_score !== null ? <span className="text-xs text-slate-400">last: {w.last_score}%</span> : null}
                    <Link href={`/student/learn?topic=${w.topic_id}`} className="text-xs font-semibold text-rose-600 hover:underline">
                      Review →
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      ) : null}

      {totalAttempts === 0 ? (
        <EmptyState
          title="No attempts recorded yet"
          hint="Start the learning path — each topic has three levels with a short check after every level."
        />
      ) : null}

      <Card className="mt-6">
        <CardTitle>Thinking about what&apos;s next?</CardTitle>
        <p className="text-sm text-slate-600">
          {strongest
            ? `Your results suggest you currently work most confidently in ${strongest.name}. If you enjoy it, you might like exploring related topics beyond the syllabus, puzzle sets, or how the subject is used in real careers — ask your teacher for pointers.`
            : 'As you complete more level checks and tests, this space will note which subjects you are growing strongest in and suggest directions you could explore.'}{' '}
          This is general study guidance based on your recorded results — it is <strong>not</strong> a prediction or a
          decision about your future, and choices about streams or careers should also involve your family and teachers.
        </p>
      </Card>

      <Card className="mt-6">
        <CardTitle>How progress works (three different things)</CardTitle>
        <ul className="space-y-2 text-sm text-slate-600">
          <li>
            <strong>Practice attempts</strong> — every question you answer in level checks, pop quizzes, chapter tests
            and assignments. More attempts simply mean more signal; quantity alone never lowers anything.
          </li>
          <li>
            <strong>Accuracy</strong> — of all recorded attempts, the share that was correct (recent attempts count a
            bit more). A strong accuracy means your answers are right <em>right now</em>.
          </li>
          <li>
            <strong>Percentages on every page come from one place</strong> — your mastery ladder (easy → medium → hard →
            mastered). The learning path, subject pages and dashboard all show the same ladder position for a topic, so
            numbers always agree.
          </li>
          <li>
            <strong>Topic mastery</strong> — earned, not scored: you master a topic by passing the level check at{' '}
            <em>easy, then medium, then hard</em>, each at {settings.mastery_threshold}% or above. That is why a strong
            practice score can sit alongside “still learning” — you have not climbed all three rungs yet.
          </li>
        </ul>
        <p className="mt-2 text-xs text-slate-400">
          Both your view and your teacher&apos;s view read the exact same recorded data — nothing is estimated separately.
        </p>
      </Card>

      <div className="mt-4">
        <DisclaimerNote>
          Topic mastery is an estimate from your recorded attempts (recent results count more). It is a study guide, not
          a prediction of your exam score.
        </DisclaimerNote>
      </div>
    </>
  )
}
