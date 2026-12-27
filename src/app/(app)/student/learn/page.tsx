import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { requireRole } from '@/lib/auth'
import { getStudentContext, getSchoolSettings, getTopicOverrideMap, getSubjectChapters } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { LearningSession } from '@/components/topic-learner'
import { Badge, Card, CardTitle, EmptyState, MetaChips, PageHeader } from '@/components/ui'

export const metadata = { title: 'Learning path' }

const STATUS_BADGE: Record<string, { label: string; tone: 'slate' | 'amber' | 'green' | 'indigo' }> = {
  learning: { label: 'Learning', tone: 'indigo' },
  needs_review: { label: 'Needs review', tone: 'amber' },
  mastered: { label: 'Mastered', tone: 'green' }
}

export default async function LearnPage({
  searchParams
}: {
  searchParams: Promise<{ topic?: string; chapter?: string; subject?: string; pick?: string }>
}) {
  const params = await searchParams
  const profile = await requireRole('student')
  const ctx = await getStudentContext(profile)
  if (!ctx || ctx.subjects.length === 0) {
    return (
      <>
        <PageHeader title="Learning path" />
        <EmptyState title="No subjects enabled yet" hint="Your school admin needs to add subjects to your class section." />
      </>
    )
  }

  const admin = createAdminClient()
  const settings = await getSchoolSettings(ctx.schoolId)

  // ------- Host a session (topic ladder / chapter test / subject test) -------
  if (params.topic || params.chapter || params.subject) {
    if (params.topic) {
      const { data: topic } = await admin
        .from('topics')
        .select('id, title, description, status, chapter_id, chapters(id, number, title, subject_id, status)')
        .eq('id', params.topic)
        .eq('status', 'active')
        .maybeSingle()
      const chapter = topic?.chapters as unknown as { id: string; number: number; title: string; subject_id: string; status: string } | null
      const subject = ctx.subjects.find((s) => s.id === chapter?.subject_id)
      if (!topic || !chapter || !subject || chapter.status !== 'active') {
        return (
          <>
            <PageHeader title="Learning path" />
            <EmptyState title="Topic not available" hint="It may be archived or not enabled for your class." />
            <p className="mt-3 text-sm">
              <Link href="/student/learn" className="font-semibold text-rose-600 hover:underline">
                ← Back to your learning path
              </Link>
            </p>
          </>
        )
      }
      const overrides = await getTopicOverrideMap(ctx.schoolClassId, subject.id)
      const { data: progressRow } = await admin
        .from('topic_progress')
        .select('level, status, last_score')
        .eq('student_id', profile.id)
        .eq('topic_id', topic.id)
        .maybeSingle()
      return (
        <>
          <PageHeader
            title="Learn a topic"
            subtitle={`${ctx.boardName} · Class ${ctx.grade} · ${subject.name} · ${chapter.title}`}
          />
          <div className="mb-4">
            <Link href={`/student/subject/${subject.id}`} className="text-sm font-semibold text-rose-600 hover:underline">
              ← Back to {subject.name}
            </Link>
          </div>
          <LearningSession
            mode="topic"
            topic={{ id: topic.id, title: topic.title, description: topic.description }}
            chapter={{ id: chapter.id, title: chapter.title, number: chapter.number }}
            subject={{ id: subject.id, name: subject.name }}
            initialProgress={(progressRow as { level: 'easy' | 'medium' | 'hard' | 'mastered'; status: 'learning' | 'mastered' | 'needs_review'; last_score: number | null } | null) ?? null}
            threshold={settings.mastery_threshold}
          />
          {overrides.get(topic.id) === 'emphasized' ? (
            <p className="mt-3 text-xs font-semibold text-amber-700">Your teacher marked this topic as emphasized.</p>
          ) : null}
        </>
      )
    }

    if (params.chapter) {
      const { data: chapter } = await admin
        .from('chapters')
        .select('id, number, title, subject_id, status')
        .eq('id', params.chapter)
        .maybeSingle()
      const subject = ctx.subjects.find((s) => s.id === chapter?.subject_id)
      if (!chapter || !subject || chapter.status !== 'active') {
        return (
          <>
            <PageHeader title="Learning path" />
            <EmptyState title="Chapter not available" />
          </>
        )
      }
      // Chapter test unlocks only when every topic is mastered.
      const { data: topics } = await admin
        .from('topics')
        .select('id, title, description, status')
        .eq('chapter_id', chapter.id)
        .eq('status', 'active')
      const overrides = await getTopicOverrideMap(ctx.schoolClassId, subject.id)
      const active = (topics ?? []).filter((t) => overrides.get(t.id) !== 'excluded')
      const { data: progressRows } = await admin
        .from('topic_progress')
        .select('topic_id, level, status')
        .eq('student_id', profile.id)
        .in('topic_id', active.length > 0 ? active.map((t) => t.id) : ['00000000-0000-0000-0000-000000000000'])
      const mastered = new Set((progressRows ?? []).filter((p) => p.status === 'mastered').map((p) => p.topic_id))
      const ready = active.length > 0 && active.every((t) => mastered.has(t.id))
      const remainingTopics = active.filter((t) => !mastered.has(t.id)).map((t) => ({ id: t.id, title: t.title }))
      const estMinutes = Math.max(10, Math.min(30, active.length * 3))

      // ---- Chapter overview (existing approved data only) --------------------
      // Historical PYQ frequency comes from UPLOADED papers and is labelled
      // historical — never a prediction. No board weightage is shown because
      // Sahayak has no configured board paper-pattern data; nothing is invented.
      const [{ count: pyqCount }, { data: citations }, { count: practiceCount }] = await Promise.all([
        admin
          .from('pyqs')
          .select('id', { count: 'exact', head: true })
          .eq('subject_id', subject.id)
          .eq('chapter_id', chapter.id)
          .eq('status', 'active'),
        admin
          .from('chunks')
          .select('source_title, page_number')
          .eq('chapter_id', chapter.id)
          .eq('status', 'approved')
          .eq('source_type', 'textbook')
          .or(`school_id.is.null,school_id.eq.${ctx.schoolId}`)
          .order('page_number')
          .limit(20),
        admin
          .from('school_notes')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', ctx.schoolId)
          .eq('subject_id', subject.id)
          .eq('chapter_id', chapter.id)
          .eq('kind', 'practice_question')
          .eq('status', 'published')
      ])
      const seenCitations = new Set<string>()
      const citationList = (citations ?? [])
        .map((c) => `${c.source_title}${c.page_number != null ? ` · page ${c.page_number}` : ''}`)
        .filter((label) => {
          if (seenCitations.has(label)) return false
          seenCitations.add(label)
          return true
        })
        .slice(0, 4)
      const LADDER_PCT: Record<string, number> = { easy: 25, medium: 50, hard: 75, mastered: 100 }
      const progressByTopic = new Map(((progressRows ?? []) as { topic_id: string; level: string; status: string }[]).map((p) => [p.topic_id, p]))
      return (
        <>
          <PageHeader
            title={`Ch ${chapter.number}. ${chapter.title}`}
            subtitle={`${ctx.boardName} · Class ${ctx.grade} · ${subject.name} · chapter overview, topics and the chapter test`}
          />
          <div className="mb-4">
            <Link href={`/student/subject/${subject.id}`} className="text-sm font-semibold text-rose-600 hover:underline">
              ← Back to {subject.name}
            </Link>
          </div>

          {/* ---- Chapter overview: goals (topics), mastery, practice, citations ---- */}
          <Card className="mb-4">
            <CardTitle
              right={
                <Badge tone={mastered.size === active.length && active.length > 0 ? 'green' : 'slate'}>
                  {mastered.size}/{active.length} topics mastered
                </Badge>
              }
            >
              Chapter overview
            </CardTitle>
            {active.length === 0 ? (
              <p className="text-sm text-stone-500">No topics configured for this chapter yet — the overview fills in as your curriculum is set up.</p>
            ) : (
              <ul className="space-y-2">
                {active.map((t) => {
                  const p = progressByTopic.get(t.id)
                  const pct = p ? LADDER_PCT[p.level] ?? null : null
                  return (
                    <li key={t.id} className="rounded-xl border border-stone-100 px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link href={`/student/learn?topic=${t.id}`} className="text-sm font-semibold text-stone-800 hover:text-rose-600">
                          {t.title}
                        </Link>
                        {p?.status === 'mastered' ? (
                          <Badge tone="green">Mastered</Badge>
                        ) : p?.status === 'needs_review' ? (
                          <Badge tone="amber">Needs review</Badge>
                        ) : (
                          <Badge tone={pct ? 'indigo' : 'slate'}>{pct != null ? `Ladder ${pct}%` : 'Not started'}</Badge>
                        )}
                      </div>
                      {t.description ? <p className="mt-1 text-xs leading-relaxed text-stone-500">{t.description}</p> : null}
                    </li>
                  )
                })}
              </ul>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-stone-500">
              <span>
                {pyqCount && pyqCount > 0
                  ? `${pyqCount} question${pyqCount === 1 ? '' : 's'} in the uploaded previous-year papers (historical evidence — not a prediction)`
                  : 'No uploaded previous-year questions for this chapter yet'}
              </span>
              {practiceCount && practiceCount > 0 ? (
                <Link href={`/student/practice?subject=${subject.id}&chapter=${chapter.id}`} className="font-semibold text-rose-600 hover:underline">
                  {practiceCount} teacher practice question{practiceCount === 1 ? '' : 's'} →
                </Link>
              ) : null}
              <Link href={`/student/tutor?subject=${subject.id}&chapter=${chapter.id}`} className="font-semibold text-rose-600 hover:underline">
                Ask the tutor about this chapter →
              </Link>
            </div>
            {citationList.length > 0 ? (
              <p className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-500">
                <span className="font-semibold">Approved textbook citations:</span> {citationList.join(' · ')}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-stone-400">
              Board weightage appears here only when configured for your board — none is configured, so none is shown.
            </p>
          </Card>
          {!ready ? (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-semibold">
                Not ready yet — {mastered.size}/{active.length} topics mastered. This test unlocks when every topic in
                the chapter is mastered.
              </p>
              <p className="mt-1">
                {remainingTopics.length === 0
                  ? 'This chapter has no topics yet.'
                  : `Still to master (${remainingTopics.length}): ${remainingTopics.slice(0, 4).map((t) => t.title).join(', ')}${remainingTopics.length > 4 ? ` and ${remainingTopics.length - 4} more` : ''}.`}
              </p>
            </div>
          ) : (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <p className="font-semibold">Ready ✓ — every topic mastered. The test takes about {estMinutes} minutes.</p>
              <p className="mt-1 text-xs">
                This is a normal learning check — it is not timed, and you can take a break. Timed exam practice is a
                separate, optional thing your teacher can set as an assignment.
              </p>
            </div>
          )}
          <LearningSession
            mode="chapter_test"
            chapter={{ id: chapter.id, title: chapter.title, number: chapter.number }}
            subject={{ id: subject.id, name: subject.name }}
            testReady={ready}
            remainingTopics={remainingTopics}
            threshold={settings.mastery_threshold}
          />
        </>
      )
    }

    // subject mixed test
    const subject = ctx.subjects.find((s) => s.id === params.subject)
    if (!subject) {
      return (
        <>
          <PageHeader title="Learning path" />
          <EmptyState title="Subject not available" />
        </>
      )
    }
    return (
      <>
        <PageHeader title="Subject mixed test" subtitle={`${ctx.boardName} · Class ${ctx.grade} · ${subject.name}`} />
        <div className="mb-4">
          <Link href={`/student/subject/${subject.id}`} className="text-sm font-semibold text-rose-600 hover:underline">
            ← Back to {subject.name}
          </Link>
        </div>
        <LearningSession mode="subject_test" subject={{ id: subject.id, name: subject.name }} threshold={settings.mastery_threshold} />
      </>
    )
  }

  // ------- Picker: every subject → chapter → topic with its next step -------
  const [allChapters, progressRes] = await Promise.all([
    Promise.all(
      ctx.subjects.map(async (s) => ({
        subject: s,
        chapters: await getSubjectChapters(s.id),
        overrides: await getTopicOverrideMap(ctx.schoolClassId, s.id)
      }))
    ),
    admin
      .from('topic_progress')
      .select('topic_id, level, status')
      .eq('student_id', profile.id)
      .limit(2000)
  ])
  const progressMap = new Map(((progressRes.data ?? []) as { topic_id: string; level: string; status: string }[]).map((p) => [p.topic_id, p]))

  const anyStarted = [...progressMap.values()].length > 0

  // ?pick=<subjectId> keeps the subject the student came from at the top of
  // the picker without starting anything (?subject= hosts a mixed test).
  const pick = params.pick && ctx.subjects.some((s) => s.id === params.pick) ? params.pick : null
  const pickedSubject = pick ? ctx.subjects.find((s) => s.id === pick) ?? null : null
  const orderedChapters = pick
    ? [...allChapters].sort((a, b) => (b.subject.id === pick ? 1 : 0) - (a.subject.id === pick ? 1 : 0))
    : allChapters

  return (
    <>
      <PageHeader
        title="Learning path"
        subtitle={`Pick any topic — the tutor teaches it in three levels (easy → medium → hard) with a short check after each level. A level needs ${settings.mastery_threshold}% to pass.${pickedSubject ? ` ${pickedSubject.name} is shown first.` : ''}`}
      />
      <MetaChips
        className="mb-4"
        items={[
          ['Board', ctx.boardName],
          ['Class', `${ctx.className} ${ctx.section}`],
          ['Academic year', ctx.academicYear]
        ]}
      />
      {orderedChapters.map(({ subject, chapters, overrides }, subjectIndex) => {
        const topicIds = chapters.flatMap((c) => c.topics.map((t) => t.id)).filter((id) => overrides.get(id) !== 'excluded')
        const masteredCount = topicIds.filter((id) => progressMap.get(id)?.status === 'mastered').length
        return (
          <Card key={subject.id} className="mb-4">
            <CardTitle
              right={
                <div className="flex items-center gap-2">
                  <Badge tone={masteredCount === topicIds.length && topicIds.length > 0 ? 'green' : 'slate'}>
                    {masteredCount}/{topicIds.length} mastered
                  </Badge>
                  {topicIds.length > 0 ? (
                    <Link
                      href={`/student/learn?subject=${subject.id}`}
                      className="text-sm font-semibold text-rose-600 hover:underline"
                    >
                      Mixed test →
                    </Link>
                  ) : null}
                </div>
              }
            >
              {subject.name}
            </CardTitle>
            {topicIds.length === 0 ? (
              <p className="text-sm text-slate-500">
                Approved curriculum hasn&apos;t been added for this subject yet — chapters and topics appear here once
                study material is reviewed and published.{' '}
                <Link href="/student/syllabus" className="font-semibold text-rose-600 hover:underline">
                  Syllabus →
                </Link>
              </p>
            ) : (
              <div className="space-y-2.5">
                {chapters.map((c, chapterIndex) => {
                  const activeTopics = c.topics.filter((t) => overrides.get(t.id) !== 'excluded')
                  const allMastered = activeTopics.length > 0 && activeTopics.every((t) => progressMap.get(t.id)?.status === 'mastered')
                  const chapterMastered = activeTopics.filter((t) => progressMap.get(t.id)?.status === 'mastered').length
                  // Open chapters the student has already begun (or the very first
                  // one overall); keep untouched chapters collapsed for scanning.
                  const open = activeTopics.some((t) => progressMap.has(t.id)) || (!anyStarted && subjectIndex === 0 && chapterIndex === 0)
                  const DOT: Record<string, string> = {
                    mastered: 'bg-emerald-500',
                    needs_review: 'bg-amber-500',
                    learning: 'bg-rose-500'
                  }
                  return (
                    <details key={c.id} open={open} className="group rounded-xl border border-stone-200/80 bg-white">
                      <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-stone-400 transition-transform group-open:rotate-90"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 text-sm font-bold text-slate-700">
                          Ch {c.number}. {c.title}
                        </span>
                        {allMastered ? (
                          <Badge tone="green">Chapter complete</Badge>
                        ) : (
                          <span className="shrink-0 text-xs text-slate-400">
                            {activeTopics.length === 0
                              ? 'no topics yet'
                              : `${chapterMastered}/${activeTopics.length} mastered`}
                          </span>
                        )}
                      </summary>
                      <div className="border-t border-stone-100 px-3 py-2.5">
                        <ul className="space-y-1">
                          {c.topics.map((t) => {
                            const p = progressMap.get(t.id)
                            const excluded = overrides.get(t.id) === 'excluded'
                            const emphasized = overrides.get(t.id) === 'emphasized'
                            const badge = p ? STATUS_BADGE[p.status] : null
                            return (
                              <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-100 px-3 py-1.5 text-sm">
                                <span
                                  aria-hidden="true"
                                  className={`h-2 w-2 shrink-0 rounded-full ${p && DOT[p.status] ? DOT[p.status] : 'bg-stone-300'}`}
                                />
                                <span className="min-w-0 flex-1 text-slate-700">{t.title}</span>
                                {excluded ? <Badge tone="rose">Not in syllabus</Badge> : null}
                                {emphasized ? <Badge tone="amber">Emphasized</Badge> : null}
                                {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : <Badge tone="slate">Not started</Badge>}
                                {!excluded ? (
                                  <Link href={`/student/learn?topic=${t.id}`} className="pill-soft">
                                    {p ? 'Continue' : 'Learn'} →
                                  </Link>
                                ) : null}
                              </li>
                            )
                          })}
                        </ul>
                        <div className="mt-2.5">
                          {allMastered ? (
                            <Link
                              href={`/student/learn?chapter=${c.id}`}
                              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                            >
                              Chapter test unlocked — take it →
                            </Link>
                          ) : (
                            <p className="text-xs text-stone-400">
                              Chapter test unlocks when all {activeTopics.length} topics are mastered.
                            </p>
                          )}
                        </div>
                      </div>
                    </details>
                  )
                })}
              </div>
            )}
          </Card>
        )
      })}
    </>
  )
}
