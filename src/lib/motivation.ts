import 'server-only'

/**
 * Motivation & guidance helpers — every value here is derived from RECORDED
 * results (quizzes, practice attempts, topic_progress). Nothing is invented,
 * no leaderboards exist, and streaks are framed as friendly consistency
 * trackers that pause when a student takes a break (never shame).
 */

export interface AttemptLike {
  correct: boolean
  created_at: string
  topic_id?: string | null
}

// ---------------------------------------------------------------------------
// Streak (consistency, forgiving by design)
// ---------------------------------------------------------------------------

/** Distinct UTC dates (yyyy-mm-dd) with at least one recorded attempt. */
export function activeDays(attempts: AttemptLike[]): Set<string> {
  const days = new Set<string>()
  for (const a of attempts) days.add(a.created_at.slice(0, 10))
  return days
}

/**
 * Consecutive active days ending today (or yesterday — one grace day so a
 * student who practised yesterday but not yet today doesn't see a broken
 * streak in the morning).
 */
export function computeStreak(attempts: AttemptLike[]): number {
  const days = activeDays(attempts)
  if (days.size === 0) return 0
  const fmt = (d: Date) => d.toISOString().slice(0, 10)
  const cursor = new Date()
  if (!days.has(fmt(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1)
    if (!days.has(fmt(cursor))) return 0
  }
  let streak = 0
  while (days.has(fmt(cursor))) {
    streak += 1
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  return streak
}

// ---------------------------------------------------------------------------
// Badges & milestones (derived, optional, never ranking against other students)
// ---------------------------------------------------------------------------

export interface Badge {
  key: string
  label: string
  description: string
  earned: boolean
}

export function computeBadges(opts: {
  attempts: AttemptLike[]
  streak: number
  masteredTopics: number
  masteredChapters: number
  comebacks: number
  revisionsCompleted: number
}): Badge[] {
  const totalAttempts = opts.attempts.length
  const correctToday = opts.attempts.filter((a) => a.created_at.slice(0, 10) === new Date().toISOString().slice(0, 10) && a.correct).length
  return [
    {
      key: 'first_steps',
      label: 'First steps',
      description: 'Recorded your first practice attempt',
      earned: totalAttempts >= 1
    },
    {
      key: 'consistency',
      label: 'Consistent',
      description: 'Practised 3 days in a row',
      earned: opts.streak >= 3
    },
    {
      key: 'momentum',
      label: 'Momentum',
      description: 'Practised 7 days in a row',
      earned: opts.streak >= 7
    },
    {
      key: 'sharp_eye',
      label: 'Sharp eye',
      description: '5 correct answers in one day',
      earned: correctToday >= 5
    },
    {
      key: 'first_mastery',
      label: 'First mastery',
      description: 'Mastered your first topic (easy → medium → hard)',
      earned: opts.masteredTopics >= 1
    },
    {
      key: 'topic_collector',
      label: 'Topic collector',
      description: 'Mastered 5 topics',
      earned: opts.masteredTopics >= 5
    },
    {
      key: 'chapter_champion',
      label: 'Chapter champion',
      description: 'Completed every topic in a chapter',
      earned: opts.masteredChapters >= 1
    },
    {
      key: 'comeback',
      label: 'Comeback',
      description: 'Passed a level check after missing it',
      earned: opts.comebacks >= 1
    },
    {
      key: 'revision_champ',
      label: 'Revision champ',
      description: 'Turned a “needs review” topic into mastery',
      earned: opts.revisionsCompleted >= 1
    }
  ]
}

// ---------------------------------------------------------------------------
// Next action & spaced revision
// ---------------------------------------------------------------------------

export interface TopicRef {
  id: string
  title: string
  chapterId: string
  chapterTitle: string
  chapterNumber: number
  subjectId: string
  subjectName: string
}

export interface ProgressRow {
  topic_id: string
  level: string
  status: string
  last_score: number | null
  updated_at: string
  quiz_attempts?: number
}

export interface NextAction {
  kind: 'learn' | 'revise' | 'chapter_test' | 'practice'
  href: string
  title: string
  subjectName: string
  detail: string
  reason: string
  estMinutes: number
  cta: string
}

const LEVEL_LABEL: Record<string, string> = { easy: 'easy', medium: 'medium', hard: 'hard', mastered: 'hard' }

/**
 * Time ESTIMATES (never guarantees) built from a simple, stated model:
 * each remaining ladder level = ~2.5 min reading the explanation + ~1.5 min
 * answering its short check = ~4 min; a review pass adds one re-read of the
 * previous explanation. Estimates are shown with an "≈" and the word
 * "estimate" in the UI so students treat them as planning aids.
 */
export function estimateTopicMinutes(
  status: string | undefined,
  level: string | undefined,
  purpose: 'learn' | 'revise' | 'test' | 'practice' = 'learn'
): number {
  const LEVELS_LEFT: Record<string, number> = { easy: 3, medium: 2, hard: 1, mastered: 0 }
  if (purpose === 'test') return 15 // chapter test: ~2 min per topic, min 10 (page clamps 10–30)
  if (purpose === 'practice') return 10 // a short set of previous-year questions
  if (status === 'needs_review') return 6 // re-read explanation + retry the failed check
  if (status === 'mastered') return 5 // spaced refresh: skim + one re-check
  return Math.max(4, Math.min(16, (LEVELS_LEFT[level ?? 'easy'] ?? 3) * 4))
}

/**
 * ONE recommended next step. Priority:
 *   1. overdue deadline (not mastered) — catch up
 *   2. needs_review topic — revise with a different explanation
 *   3. topic mid-ladder — continue where you left off
 *   4. next not-started topic
 *   5. chapter test if a chapter is fully mastered
 *   6. free practice as the fallback
 */
export function computeNextAction(opts: {
  topics: TopicRef[]
  progress: ProgressRow[]
  overdueTopicIds: string[]
  masteredChapterIds: string[]
  attemptCount: number
}): NextAction | null {
  const { topics, progress } = opts
  if (topics.length === 0) return null
  const byId = new Map(progress.map((p) => [p.topic_id, p]))

  const overdue = topics.find((t) => opts.overdueTopicIds.includes(t.id) && byId.get(t.id)?.status !== 'mastered')
  if (overdue) {
    return {
      kind: 'learn',
      href: `/student/learn?topic=${overdue.id}`,
      title: overdue.title,
      subjectName: overdue.subjectName,
      detail: `${overdue.chapterTitle} · ${LEVEL_LABEL[byId.get(overdue.id)?.level ?? 'easy']} level`,
      reason: 'A topic your teacher set a deadline for — catch up before it slips further.',
      estMinutes: estimateTopicMinutes(byId.get(overdue.id)?.status, byId.get(overdue.id)?.level),
      cta: 'Catch up now'
    }
  }

  const needsReview = topics.find((t) => byId.get(t.id)?.status === 'needs_review')
  if (needsReview) {
    return {
      kind: 'revise',
      href: `/student/learn?topic=${needsReview.id}`,
      title: needsReview.title,
      subjectName: needsReview.subjectName,
      detail: `${needsReview.chapterTitle} · last check ${needsReview ? byId.get(needsReview.id)?.last_score ?? '—' : '—'}%`,
      reason: 'You missed the last level check here — the tutor will explain it differently this time.',
      estMinutes: estimateTopicMinutes('needs_review', byId.get(needsReview.id)?.level, 'revise'),
      cta: 'Revise this topic'
    }
  }

  const inProgress = topics.find((t) => {
    const p = byId.get(t.id)
    return p && p.status === 'learning' && p.level !== 'easy'
  })
  if (inProgress) {
    const p = byId.get(inProgress.id)!
    return {
      kind: 'learn',
      href: `/student/learn?topic=${inProgress.id}`,
      title: inProgress.title,
      subjectName: inProgress.subjectName,
      detail: `${inProgress.chapterTitle} · next: ${p.level === 'medium' ? 'medium' : 'hard'} level check`,
      reason: 'You are part-way up the mastery ladder — one more level and this topic is done.',
      estMinutes: estimateTopicMinutes(p.status, p.level),
      cta: 'Continue learning'
    }
  }

  const chapterDone = topics.find((t) => opts.masteredChapterIds.includes(t.chapterId))
  if (chapterDone) {
    return {
      kind: 'chapter_test',
      href: `/student/learn?chapter=${chapterDone.chapterId}`,
      title: `Chapter test — ${chapterDone.chapterTitle}`,
      subjectName: chapterDone.subjectName,
      detail: 'All topics mastered — the chapter test is ready.',
      reason: 'You finished every topic in this chapter, so its test just unlocked.',
      estMinutes: estimateTopicMinutes(undefined, undefined, 'test'),
      cta: 'Take the chapter test'
    }
  }

  const fresh = topics.find((t) => !byId.has(t.id))
  if (fresh) {
    return {
      kind: 'learn',
      href: `/student/learn?topic=${fresh.id}`,
      title: fresh.title,
      subjectName: fresh.subjectName,
      detail: `${fresh.chapterTitle} · starts at easy level`,
      reason: opts.attemptCount === 0 ? 'A friendly first topic — the tutor teaches it step by step.' : 'Next topic in your syllabus.',
      estMinutes: estimateTopicMinutes(undefined, 'easy'),
      cta: 'Start learning'
    }
  }

  const anyTopic = topics[0]
  return {
    kind: 'practice',
    href: `/student/practice?subject=${anyTopic.subjectId}`,
    title: `Practice — ${anyTopic.subjectName}`,
    subjectName: anyTopic.subjectName,
    detail: 'All topics mastered in this subject — keep sharp with previous-year questions.',
    reason: 'Everything is mastered here, so practice keeps it fresh.',
    estMinutes: 10,
    cta: 'Practise now'
  }
}

export interface RevisionItem {
  topic: TopicRef
  reason: string
  estMinutes: number
}

const STALE_DAYS = 14

/**
 * Spaced revision: short review sets drawn from recorded results —
 * missed checks first, then mastered topics going stale, then deadlines ahead.
 */
export function computeRevisionQueue(opts: {
  topics: TopicRef[]
  progress: ProgressRow[]
  attemptsByTopic: Map<string, string> // topic_id → last attempt ISO date
  upcomingDeadlines: { topic_id: string; due_at: string }[]
  limit?: number
}): RevisionItem[] {
  const { topics, progress } = opts
  const byId = new Map(progress.map((p) => [p.topic_id, p]))
  const now = Date.now()
  const items: RevisionItem[] = []

  for (const t of topics) {
    const p = byId.get(t.id)
    if (p?.status === 'needs_review') {
      items.push({ topic: t, reason: 'Missed your last level check — retry with a different explanation.', estMinutes: estimateTopicMinutes('needs_review', p.level, 'revise') })
    }
  }
  for (const t of topics) {
    const p = byId.get(t.id)
    if (p?.status !== 'mastered') continue
    const last = opts.attemptsByTopic.get(t.id)
    const ageDays = last ? (now - new Date(last).getTime()) / 86_400_000 : STALE_DAYS + 1
    if (ageDays >= STALE_DAYS) {
      items.push({
        topic: t,
        reason: `Mastered ${Math.floor(ageDays)} days ago — a quick refresh keeps it fresh.`,
        estMinutes: estimateTopicMinutes('mastered', p.level, 'revise')
      })
    }
  }
  for (const d of opts.upcomingDeadlines) {
    const t = topics.find((x) => x.id === d.topic_id)
    const days = Math.ceil((new Date(d.due_at).getTime() - now) / 86_400_000)
    if (t && byId.get(t.id)?.status !== 'mastered' && days > 0 && days <= 7) {
      items.push({ topic: t, reason: `Deadline in ${days} day${days === 1 ? '' : 's'} — not mastered yet.`, estMinutes: estimateTopicMinutes(byId.get(t.id)?.status, byId.get(t.id)?.level) })
    }
  }
  return items.slice(0, opts.limit ?? 4)
}
