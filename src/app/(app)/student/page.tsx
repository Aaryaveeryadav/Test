import Link from 'next/link'
import { cookies } from 'next/headers'
import { Flame, Sparkles, Timer } from 'lucide-react'
import { requireRole } from '@/lib/auth'
import { getStudentContext, getSubjectChapters, getTopicOverrideMap } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ladderPct, subjectProgress } from '@/lib/progress'
import { DailyGoal, DailyTaskCard } from '@/components/daily-goal'
import { Badge, Card, CardTitle, EmptyState, MasteryBadge, PageHeader, ProgressBar } from '@/components/ui'
import { formatDateTime, truncate } from '@/lib/utils'
import { LANG_COOKIE, resolveLang, t, type Lang } from '@/lib/i18n'
import {
  computeBadges,
  computeNextAction,
  computeRevisionQueue,
  computeStreak,
  type ProgressRow,
  type TopicRef
} from '@/lib/motivation'

export const metadata = { title: 'Student dashboard' }

function isToday(iso: string): boolean {
  const d = new Date(iso)
  const now = new Date()
  return (
    d.getUTCFullYear() === now.getUTCFullYear() &&
    d.getUTCMonth() === now.getUTCMonth() &&
    d.getUTCDate() === now.getUTCDate()
  )
}

export default async function StudentDashboard() {
  const profile = await requireRole('student')
  const lang: Lang = resolveLang((await cookies()).get(LANG_COOKIE)?.value)
  const ctx = await getStudentContext(profile)
  if (!ctx) {
    return (
      <>
        <PageHeader title="Welcome!" />
        <EmptyState
          title="Your class and subjects are not set up yet"
          hint="Your school administrator needs to enroll you in a class. Please check back after they confirm, or contact your school office."
        />
      </>
    )
  }

  const admin = createAdminClient()
  const [{ data: attempts }, { data: chats }, { data: assignments }, { data: progressRows }, { data: deadlines }, { data: mistakes }, { data: learningEvents }] =
    await Promise.all([
      admin
        .from('practice_attempts')
        .select('subject_id, topic_id, correct, created_at')
        .eq('student_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(500),
      admin
        .from('chats')
        .select('id, title, subject_id, last_message_at')
        .eq('student_id', profile.id)
        .order('last_message_at', { ascending: false })
        .limit(5),
      admin
        .from('assignments')
        .select('id, title, due_at, status, subject_id, subjects(name), submissions(score, status)')
        .eq('school_class_id', ctx.schoolClassId)
        .eq('status', 'open')
        .order('due_at', { ascending: true })
        .limit(6),
      admin.from('topic_progress').select('topic_id, level, status, last_score, updated_at').eq('student_id', profile.id).limit(2000),
      admin
        .from('topic_deadlines')
        .select('topic_id, due_at, topics(title)')
        .eq('school_class_id', ctx.schoolClassId)
        .order('due_at')
        .limit(100),
      admin.from('mistake_notebook').select('id, resolved', { count: 'exact', head: false }).eq('student_id', profile.id).limit(500),
      admin.from('learning_events').select('kind').eq('student_id', profile.id).limit(1000)
    ])

  // ---- Topic universe with mastery state ------------------------------------
  const progress = (progressRows ?? []) as ProgressRow[]
  const progressMap = new Map(progress.map((p) => [p.topic_id, p]))
  const subjectsWithTopics = await Promise.all(
    ctx.subjects.map(async (s) => ({
      subject: s,
      chapters: await getSubjectChapters(s.id),
      overrides: await getTopicOverrideMap(ctx.schoolClassId, s.id)
    }))
  )
  const topics: TopicRef[] = subjectsWithTopics.flatMap(({ subject, chapters, overrides }) =>
    chapters.flatMap((c) =>
      c.topics
        .filter((t) => overrides.get(t.id) !== 'excluded')
        .map((t) => ({
          id: t.id,
          title: t.title,
          chapterId: c.id,
          chapterTitle: `Ch ${c.number}. ${c.title}`,
          chapterNumber: c.number,
          subjectId: subject.id,
          subjectName: subject.name
        }))
    )
  )

  // Chapters fully mastered (for milestones + chapter-test suggestion).
  const topicsByChapter = new Map<string, TopicRef[]>()
  for (const t of topics) {
    const list = topicsByChapter.get(t.chapterId) ?? []
    list.push(t)
    topicsByChapter.set(t.chapterId, list)
  }
  const masteredChapterIds = [...topicsByChapter.entries()]
    .filter(([, ts]) => ts.length > 0 && ts.every((t) => progressMap.get(t.id)?.status === 'mastered'))
    .map(([chapterId]) => chapterId)

  // ---- Attempts-derived signals --------------------------------------------
  const attemptsBySubject = new Map<string, { correct: boolean; topic_id: string | null; created_at: string }[]>()
  const lastAttemptByTopic = new Map<string, string>()
  for (const a of attempts ?? []) {
    const list = attemptsBySubject.get(a.subject_id) ?? []
    list.push(a)
    attemptsBySubject.set(a.subject_id, list)
    if (a.topic_id && !lastAttemptByTopic.has(a.topic_id)) lastAttemptByTopic.set(a.topic_id, a.created_at)
  }
  const doneToday = (attempts ?? []).filter((a) => isToday(a.created_at)).length
  const streak = computeStreak(attempts ?? [])

  // Deadlines: overdue + upcoming (excluding mastered topics).
  const now = Date.now()
  const overdueTopicIds = (deadlines ?? [])
    .filter((d) => new Date(d.due_at).getTime() < now && progressMap.get(d.topic_id)?.status !== 'mastered')
    .map((d) => d.topic_id)
  const upcomingDeadlines = (deadlines ?? [])
    .filter((d) => new Date(d.due_at).getTime() >= now)
    .map((d) => ({ topic_id: d.topic_id, due_at: d.due_at }))

  // ---- ONE next step + spaced revision -------------------------------------
  const nextAction = computeNextAction({
    topics,
    progress,
    overdueTopicIds,
    masteredChapterIds,
    attemptCount: (attempts ?? []).length
  })
  const revision = computeRevisionQueue({ topics, progress, attemptsByTopic: lastAttemptByTopic, upcomingDeadlines, limit: 3 })

  // ---- Badges (persisted learning events + recorded results only) ----------
  // comeback / revision counts come from the learning_events table (written
  // when a needs_review topic is re-mastered, or a mastered topic re-passes a
  // check) — no more proxies from quiz-attempt counts.
  const masteredTopics = progress.filter((p) => p.status === 'mastered').length
  const comebacks = (learningEvents ?? []).filter((e) => e.kind === 'comeback').length
  const revisionsCompleted = (learningEvents ?? []).filter((e) => e.kind === 'revision_completed').length
  const badges = computeBadges({
    attempts: attempts ?? [],
    streak,
    masteredTopics,
    masteredChapters: masteredChapterIds.length,
    comebacks,
    revisionsCompleted
  })
  const openMistakes = (mistakes ?? []).filter((m) => !m.resolved).length

  // Only subjects that actually have active (non-excluded) topics are
  // learnable — recommendations and quick links never point at a subject the
  // approved curriculum hasn't been added for yet.
  const learnableSubjectIds = new Set(topics.map((t) => t.subjectId))
  const learnableSubjects = ctx.subjects.filter((s) => learnableSubjectIds.has(s.id))
  const attempted = ctx.subjects
    .map((s) => ({ subject: s, pct: subjectProgress(attemptsBySubject.get(s.id) ?? []) }))
    .filter((x) => x.pct !== null && (attemptsBySubject.get(x.subject.id) ?? []).length > 0 && learnableSubjectIds.has(x.subject.id))
  const focus =
    attempted.length > 0
      ? attempted.reduce((min, x) => ((x.pct ?? 100) < (min.pct ?? 100) ? x : min), attempted[0]).subject
      : (learnableSubjects[0] ?? null)

  return (
    <>
      <PageHeader
        title={`Hi ${profile.full_name.split(' ')[0]} 👋`}
        subtitle={`${ctx.schoolName} · ${ctx.boardName} · ${ctx.className} ${ctx.section} · ${ctx.academicYear}`}
      />

      {/* ---- Continue learning — the most prominent action on the page ---- */}
      <section className="card mt-6 border-rose-200 bg-gradient-to-br from-blush-50 to-white" aria-labelledby="next-action-title">
        <h2 id="next-action-title" className="font-serif text-2xl font-bold tracking-tight text-stone-900 sm:text-[28px]">
          Continue learning
        </h2>
        <p className="mt-1 text-xs text-stone-500">
          One recommendation based on your recorded quizzes, practice and deadlines — always your choice.
        </p>
        {nextAction ? (
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={nextAction.kind === 'revise' ? 'amber' : nextAction.kind === 'chapter_test' ? 'green' : 'indigo'}>
                    {nextAction.kind === 'revise' ? 'Revision' : nextAction.kind === 'chapter_test' ? 'Test unlocked' : 'Next lesson'}
                  </Badge>
                  <span className="flex items-center gap-1 text-xs font-semibold text-stone-500">
                    <Timer className="h-3.5 w-3.5" />≈ {nextAction.estMinutes} min (estimate) · {nextAction.subjectName}
                  </span>
                </div>
                <p className="mt-2 font-serif text-xl font-bold text-stone-900">{nextAction.title}</p>
                <p className="text-sm text-stone-500">{nextAction.detail}</p>
                <p className="mt-1 text-xs text-stone-400">Why this: {nextAction.reason}</p>
              </div>
              <Link href={nextAction.href} className="btn-primary shrink-0 px-5 py-2.5 sm:self-center">
                <Sparkles className="h-4 w-4" />
                {nextAction.cta}
              </Link>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-stone-500">
            No topics are available yet — your subjects appear here as soon as the curriculum is set up.{' '}
            <Link href="/student/syllabus" className="font-semibold text-rose-600 hover:underline">
              Check the syllabus page
            </Link>{' '}
            to see what has been published so far.
          </p>
        )}

        {revision.length > 0 ? (
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-400">
              Spaced revision (short, optional — times are estimates)
            </p>
            <ul className="space-y-1.5">
              {revision.map((r) => (
                <li key={r.topic.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-stone-100">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-stone-700">{truncate(r.topic.title, 46)}</span>
                    <span className="block text-xs text-stone-400">{r.reason}</span>
                  </span>
                  <span className="text-xs text-stone-400">≈ {r.estMinutes} min</span>
                  <Link href={`/student/learn?topic=${r.topic.id}`} className="pill-soft">
                    Review →
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="mt-4 border-t border-stone-100 pt-3 text-sm text-stone-600">
          Want the whole day in one list — mistakes to clear, exam-plan tasks, revision and practice?{' '}
          <Link href="/student/today" className="font-semibold text-rose-600 hover:underline">
            Open your Today queue →
          </Link>
        </p>
      </section>

      <DailyTaskCard doneToday={doneToday} lang={lang} />

      {/* ---- Streak + mistakes teaser ---- */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardTitle
            right={
              <span className="flex items-center gap-1 text-sm font-bold text-rose-600">
                <Flame className="h-4 w-4" />
                {streak} day{streak === 1 ? '' : 's'}
              </span>
            }
          >
            Practice streak
          </CardTitle>
          <p className="text-sm text-stone-600">
            {streak === 0
              ? 'No active streak — record one attempt today to start one.'
              : `You practised ${streak} day${streak === 1 ? '' : 's'} in a row. Nice consistency!`}
          </p>
          <p className="mt-1 text-xs text-stone-400">
            Took a break? No problem — a streak just pauses, nothing is lost. It is a friendly tracker, not a score.
          </p>
          {openMistakes > 0 ? (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <Link href="/student/mistakes" className="font-semibold underline">
                {openMistakes} question{openMistakes === 1 ? '' : 's'} waiting in your mistake notebook
              </Link>{' '}
              — short review set, big wins.
            </p>
          ) : null}
        </Card>

        <Card>
          <CardTitle right={<Link href="/student/progress" className="text-sm font-semibold text-rose-600 hover:underline">All badges →</Link>}>
            Milestones
          </CardTitle>
          <div className="flex flex-wrap gap-1.5">
            {badges.filter((b) => b.earned).length === 0 ? (
              <p className="text-sm text-stone-500">
                Badges appear as you practise — the first one comes after your very first attempt.
              </p>
            ) : (
              badges
                .filter((b) => b.earned)
                .map((b) => (
                  <span
                    key={b.key}
                    title={b.description}
                    className="rounded-full bg-blush-100 px-3 py-1 text-xs font-bold text-rose-700"
                  >
                    {b.label}
                  </span>
                ))
            )}
          </div>
          <p className="mt-2 text-xs text-stone-400">
            {masteredTopics} topic{masteredTopics === 1 ? '' : 's'} mastered · {masteredChapterIds.length} chapter
            {masteredChapterIds.length === 1 ? '' : 's'} completed. Badges are personal — there are no leaderboards.
          </p>
        </Card>
      </div>

      {/* Study plan */}
      <section className="card mt-6">
        <h2 className="font-serif text-2xl font-bold text-stone-900">{t(lang, 'dash_plan_t')}</h2>
        <p className="mt-1 text-xs text-stone-400">{t(lang, 'dash_plan_note')}</p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {focus ? (
            <Link href={`/student/subject/${focus.id}`} className="btn-secondary">
              {t(lang, 'dash_continue')}
              {focus.name ? ` · ${focus.name}` : ''}
            </Link>
          ) : null}
          {focus ? (
            <Link href={`/student/practice?subject=${focus.id}`} className="btn-secondary">
              {t(lang, 'dash_practise')}
            </Link>
          ) : null}
          <Link href="/student/tutor" className="btn-secondary">
            {lang === 'hi' ? 'प्रश्न पूछें' : 'Ask a question'}
          </Link>
          <Link href="/student/progress" className="btn-secondary">
            {t(lang, '/student/progress')}
          </Link>
        </div>
        <DailyGoal doneToday={doneToday} lang={lang} />
      </section>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle
            right={
              <Link href="/student/syllabus" className="text-sm font-semibold text-rose-600 hover:underline">
                {t(lang, '/student/syllabus')} →
              </Link>
            }
          >
            {t(lang, 'dash_my_subjects')}
          </CardTitle>
          {ctx.subjects.length === 0 ? (
            <EmptyState title="No subjects enabled yet" hint="Your school will add subjects to your class soon." />
          ) : (
            <ul className="space-y-3">
              {ctx.subjects.map((s) => {
                const masteredHere = topics.filter((t) => t.subjectId === s.id && progressMap.get(t.id)?.status === 'mastered').length
                const totalHere = topics.filter((t) => t.subjectId === s.id).length
                const pct = totalHere > 0 ? Math.round((masteredHere / totalHere) * 100) : null
                const hasTopics = totalHere > 0
                return (
                  <li key={s.id} className="rounded-2xl border border-stone-200/80 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/student/subject/${s.id}`}
                        className="font-serif text-lg font-bold text-stone-900 hover:text-rose-600"
                      >
                        {s.name}
                      </Link>
                      <MasteryBadge pct={pct} />
                    </div>
                    <div className="mt-2">
                      <ProgressBar pct={pct} />
                    </div>
                    {hasTopics ? (
                      <div className="mt-2 flex flex-wrap gap-3 text-xs">
                        <span className="text-stone-400">
                          {masteredHere}/{totalHere} topics mastered
                        </span>
                        <Link href={`/student/learn?subject=${s.id}`} className="font-medium text-rose-600 hover:underline">
                          Learn
                        </Link>
                        <Link href={`/student/tutor?subject=${s.id}`} className="font-medium text-rose-600 hover:underline">
                          Ask tutor
                        </Link>
                        <Link
                          href={`/student/practice?subject=${s.id}`}
                          className="font-medium text-rose-600 hover:underline"
                        >
                          Practice
                        </Link>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-stone-400">
                        Approved curriculum hasn&apos;t been added for this subject yet — lessons, practice and the tutor
                        unlock once material is reviewed and published.{' '}
                        <Link href="/student/syllabus" className="font-semibold text-rose-600 hover:underline">
                          Syllabus →
                        </Link>
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardTitle
              right={
                <Link href="/student/tutor" className="text-sm font-semibold text-rose-600 hover:underline">
                  {t(lang, 'dash_ask_tutor')}
                </Link>
              }
            >
              {t(lang, 'dash_recent_q')}
            </CardTitle>
            {chats?.length ? (
              <ul className="divide-y divide-stone-100">
                {chats.map((c) => (
                  <li key={c.id} className="py-2">
                    <Link
                      href={`/student/tutor/${c.id}`}
                      className="text-sm font-medium text-stone-700 hover:text-rose-600"
                    >
                      {truncate(c.title, 60)}
                    </Link>
                    <p className="text-xs text-stone-400">{formatDateTime(c.last_message_at)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-stone-500">
                No questions yet. Try asking the tutor about a topic you are studying.
              </p>
            )}
          </Card>

          <Card>
            <CardTitle
              right={
                <Link href="/student/assignments" className="text-sm font-semibold text-rose-600 hover:underline">
                  {t(lang, '/student/assignments')} →
                </Link>
              }
            >
              {t(lang, 'dash_assignments_due')}
            </CardTitle>
            {assignments?.length ? (
              <ul className="space-y-2">
                {assignments.map((a) => {
                  const subj = (a.subjects as unknown as { name: string } | null)?.name ?? ''
                  const sub = (a.submissions as unknown as { score: number | null; status: string }[] | null)?.[0]
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link
                        href={`/student/assignments/${a.id}`}
                        className="font-medium text-stone-700 hover:text-rose-600"
                      >
                        {truncate(a.title, 46)} <span className="text-stone-400">· {subj}</span>
                      </Link>
                      <span className="shrink-0 text-xs text-stone-500">
                        {sub
                          ? sub.status === 'graded'
                            ? `Scored ${sub.score}`
                            : 'Submitted'
                          : a.due_at
                            ? formatDateTime(a.due_at)
                            : 'Open'}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="text-sm text-stone-500">Nothing due right now. 🎉</p>
            )}
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardTitle>{t(lang, 'dash_progress_calc')}</CardTitle>
        <p className="text-sm text-stone-600">
          {lang === 'hi'
            ? 'प्रगति केवल आपके दर्ज अभ्यास प्रयासों और गृहकार्य परिणामों से आती है — ट्यूटर से चैट से कभी नहीं। अभ्यास करते रहें: हर प्रयास आपकी विषय-दक्षता अपडेट करता है। आपका दैनिक लक्ष्य केवल इसी उपकरण पर रहने वाली व्यक्तिगत योजना है — यह अंक नहीं है।'
            : 'Progress comes only from your recorded practice attempts and assignment results — never from your chats with the tutor. Keep practising: each attempt updates your topic mastery. Your daily goal is a personal planning aid stored on this device only — it is not a score.'}
        </p>
      </Card>
    </>
  )
}
