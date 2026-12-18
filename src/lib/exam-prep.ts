/**
 * Exam Preparation Mode — planning engine (PURE functions, no imports).
 *
 * Everything here is deterministic and transparent: the same inputs always
 * produce the same plan, and every scheduled task carries the exact reasons it
 * was chosen. The rules are printed in the student UI ("How priorities are
 * decided") so the plan is never a black box.
 *
 * Signals used, in order of influence (weights below):
 *  1. the student's own per-topic status (not_studied > needs_revision > not_sure > confident)
 *  2. recorded quiz evidence (needs_review status, low last score) — "your recent
 *     quiz showed this needs revision"
 *  3. teacher importance — topic_overrides 'emphasized' — "marked important by
 *     your teacher"
 *  4. historical PYQ frequency from UPLOADED papers (chapter-level count) —
 *     labelled as historical evidence; when no PYQs are uploaded, NO weight is
 *     invented — curriculum fundamentals (earlier chapters first) act as the
 *     prerequisite proxy instead
 *  5. estimated time from the shared estimateTopicMinutes model (passed in —
 *     this module stays dependency-free)
 */

export type SelfStatus = 'not_studied' | 'needs_revision' | 'confident' | 'not_sure'

export interface TopicInput {
  id: string
  title: string
  chapterId: string
  chapterNumber: number
  chapterTitle: string
  orderInChapter: number
  estMinutes: number
  selfStatus: SelfStatus | null
  progressStatus: 'learning' | 'mastered' | 'needs_review' | null
  lastScore: number | null
  emphasized: boolean
  pyqCount: number // historical count of uploaded PYQs for the CHAPTER
}

export interface PlanTask {
  kind: 'learn' | 'revise' | 'quiz' | 'practice' | 'mock' | 'final_revision'
  topicId: string | null
  title: string
  estMinutes: number
  reason: string
  href: string
}

export interface PlannedDay {
  dayDate: string // YYYY-MM-DD
  dayIndex: number
  kind: 'study' | 'revision_buffer'
  capacityMinutes: number
  tasks: PlanTask[]
}

export interface DeferredTopic {
  topicId: string
  title: string
  reason: string
}

export interface TopicPriority {
  topicId: string
  score: number
  reasons: string[]
}

export interface BuiltSchedule {
  days: PlannedDay[]
  deferred: DeferredTopic[]
  priorities: TopicPriority[]
  bufferDays: number
}

const BASE_BY_SELF: Record<SelfStatus, number> = {
  not_studied: 30,
  needs_revision: 26,
  not_sure: 22,
  confident: 10
}

/** Priority score + human-readable reasons for one topic. Transparent by design. */
export function topicPriority(t: TopicInput, chapterCount: number): TopicPriority {
  const reasons: string[] = []
  let score: number

  if (t.selfStatus) {
    score = BASE_BY_SELF[t.selfStatus]
    const label: Record<SelfStatus, string> = {
      not_studied: 'you marked it “not studied”',
      needs_revision: 'you marked it “needs revision”',
      not_sure: 'you marked it “not sure”',
      confident: 'you marked it “confident”'
    }
    reasons.push(`Your self-assessment: ${label[t.selfStatus]}`)
  } else if (t.progressStatus === 'needs_review') {
    score = 28
    reasons.push('Your last level check here needs revision')
  } else if (t.progressStatus === 'learning') {
    score = 22
    reasons.push('Part-way up the mastery ladder in your learning path')
  } else if (t.progressStatus === 'mastered') {
    score = 8
    reasons.push('Already mastered in your learning path — kept for spaced revision')
  } else {
    score = 30
    reasons.push('No study record yet — treated as not studied')
  }

  if (t.emphasized) {
    score += 8
    reasons.push('Marked important by your teacher')
  }
  if (t.pyqCount > 0) {
    score += 6
    reasons.push(`Frequently appeared in the uploaded papers (${t.pyqCount} question${t.pyqCount === 1 ? '' : 's'} — historical evidence, not a guarantee)`)
  } else {
    reasons.push('No uploaded PYQ evidence for this chapter — weighted by curriculum fundamentals instead')
  }
  if (t.lastScore != null && t.lastScore < 50) {
    score += 8
    reasons.push(`Your recent quiz score was low (${t.lastScore}%)`)
  }
  // Prerequisite proxy: earlier chapters (and earlier topics within a chapter)
  // are taught first in the curriculum, so they get a small, capped bonus.
  const orderBonus = Math.max(0, Math.min(5, (chapterCount - t.chapterNumber + 1) * 1.5)) + (t.orderInChapter === 0 ? 1 : 0)
  score += orderBonus
  if (orderBonus >= 3) reasons.push('Earlier chapters build the foundation for later ones')

  return { topicId: t.id, score: Math.round(score * 10) / 10, reasons }
}

export const PRIORITY_RULES = [
  'Your own status comes first: “not studied” before “needs revision” before “not sure” before “confident”.',
  'Recorded quiz evidence: topics you last failed or scored low on move up.',
  'Teacher importance: topics your teacher marked important move up.',
  'Historical evidence: chapters with questions in the UPLOADED previous-year papers move up (clearly labelled — history is not a promise).',
  'Where no paper evidence exists, curriculum fundamentals (earlier chapters) are used instead of invented weights.',
  'Each task shows its own reason, so you can always see why it was planned.'
]

/**
 * Build the day-by-day schedule. Pure: same inputs → same output.
 *
 * @param topics all topics of the subject (with their inputs)
 * @param examDate ISO date (exclusive — the exam day itself is not a study day)
 * @param dailyMinutes student's available study time per day
 * @param today ISO date of "today" (injected for testability)
 * @param doneTopicIds topics whose scheduled work is already completed (history kept)
 */
export function buildSchedule(
  topics: TopicInput[],
  examDate: string,
  dailyMinutes: number,
  today: string,
  doneTopicIds: Set<string>,
  subjectId: string
): BuiltSchedule {
  const chapterCount = topics.reduce((m, t) => Math.max(m, t.chapterNumber), 0)
  const priorities = topics.map((t) => topicPriority(t, chapterCount))
  const byId = new Map(topics.map((t) => [t.id, t]))
  const scored = [...topics]
    .map((t) => ({ t, p: priorities.find((x) => x.topicId === t.id)! }))
    .sort((a, b) => b.p.score - a.p.score || a.t.chapterNumber - b.t.chapterNumber || a.t.orderInChapter - b.t.orderInChapter)

  // Calendar: study days from tomorrow (or today if empty schedule would
  // otherwise be zero) up to (exclusive) the exam date.
  const start = new Date(`${today}T00:00:00Z`)
  const exam = new Date(`${examDate}T00:00:00Z`)
  const totalDays = Math.max(0, Math.round((exam.getTime() - start.getTime()) / 86_400_000))
  const bufferDays = totalDays === 0 ? 0 : Math.max(1, Math.min(4, Math.ceil(totalDays * 0.25)))
  const studyDays = Math.max(0, totalDays - bufferDays)

  const queue = scored.filter(({ t }) => !doneTopicIds.has(t.id))
  const deferred: DeferredTopic[] = []
  const days: PlannedDay[] = []
  const chaptersWithPyq = new Map<string, { title: string; count: number; subjectId: string }>()
  for (const { t } of scored) {
    if (t.pyqCount > 0 && !chaptersWithPyq.has(t.chapterId)) {
      chaptersWithPyq.set(t.chapterId, { title: t.chapterTitle, count: t.pyqCount, subjectId: '' })
    }
  }
  const mockedChapters = new Set<string>()
  const coveredTopics: string[] = [] // scheduled (learn/revise) topics so far — for revision slots
  const weakestFirst = [...scored].sort((a, b) => {
    const ca = a.t.lastScore ?? (a.t.progressStatus === 'mastered' ? 100 : 0)
    const cb = b.t.lastScore ?? (b.t.progressStatus === 'mastered' ? 100 : 0)
    return ca - cb
  })

  const dayIso = (offset: number) => new Date(start.getTime() + offset * 86_400_000).toISOString().slice(0, 10)

  // ---- normal study days -----------------------------------------------------
  let qi = 0
  for (let d = 0; d < studyDays; d++) {
    const tasks: PlanTask[] = []
    let remaining = dailyMinutes

    // Spaced revision slot: the weakest already-covered topic, once per day.
    if (coveredTopics.length > 0 && remaining >= 6) {
      const weak = weakestFirst.find(({ t }) => coveredTopics.includes(t.id) && !doneTopicIds.has(t.id)) ?? weakestFirst.find(({ t }) => coveredTopics.includes(t.id))
      if (weak) {
        tasks.push({
          kind: 'revise',
          topicId: weak.t.id,
          title: `Quick revision — ${weak.t.title}`,
          estMinutes: 6,
          reason: 'Spaced revision: the topic you know least well, revisited while you build new material.',
          href: `/student/learn?topic=${weak.t.id}`
        })
        remaining -= 6
      }
    }

    // Main learning tasks, greedily by priority.
    while (qi < queue.length && remaining >= 10) {
      const { t, p } = queue[qi]
      const est = Math.min(t.estMinutes, remaining)
      const needsLearn = !coveredTopics.includes(t.id)
      if (needsLearn) {
        tasks.push({
          kind: t.selfStatus === 'confident' || t.progressStatus === 'mastered' ? 'revise' : 'learn',
          topicId: t.id,
          title: `${t.selfStatus === 'confident' || t.progressStatus === 'mastered' ? 'Revise' : 'Learn'} — ${t.title}`,
          estMinutes: est,
          reason: p.reasons.slice(0, 2).join(' · '),
          href: `/student/learn?topic=${t.id}`
        })
        coveredTopics.push(t.id)
        remaining -= est
      } else {
        remaining -= 0
      }
      qi++

      // A short self-check while the topic is fresh, if it fits.
      if (remaining >= 8) {
        tasks.push({
          kind: 'quiz',
          topicId: t.id,
          title: `Self-check — ${t.title}`,
          estMinutes: 8,
          reason: 'A short level-check right after studying makes the material stick (your result updates the plan).',
          href: `/student/learn?topic=${t.id}`
        })
        remaining -= 8
      }

      // Chapter test once every topic of the chapter is covered.
      const chapterTopics = scored.filter(({ t: x }) => x.chapterId === t.chapterId)
      const chapterCovered = chapterTopics.every(({ t: x }) => coveredTopics.includes(x.id) || doneTopicIds.has(x.id))
      if (chapterCovered && !mockedChapters.has(t.chapterId) && remaining >= 15) {
        mockedChapters.add(t.chapterId)
        tasks.push({
          kind: 'mock',
          topicId: null,
          title: `Chapter test — ${t.chapterTitle}`,
          estMinutes: 15,
          reason: 'You have covered every topic of this chapter — take its chapter test to lock it in.',
          href: `/student/learn?chapter=${t.chapterId}`
        })
        remaining -= 15
      }
      if (remaining < 10) break
    }

    // PYQ practice filler for chapters with uploaded evidence.
    if (remaining >= 10 && chaptersWithPyq.size > 0) {
      const chapter = [...chaptersWithPyq.values()][d % chaptersWithPyq.size]
      const pyqTopic = scored.find(({ t }) => t.chapterId && t.pyqCount > 0)
      tasks.push({
        kind: 'practice',
        topicId: pyqTopic?.t.id ?? null,
        title: `Practice — previous-year questions (${chapter.title})`,
        estMinutes: 10,
        reason: `This chapter appeared in the uploaded papers (${chapter.count} question${chapter.count === 1 ? '' : 's'}) — historical evidence worth practising.`,
        href: `/student/practice?subject=${subjectId}`
      })
      remaining -= 10
    }

    if (tasks.length > 0) days.push({ dayDate: dayIso(d), dayIndex: d + 1, kind: 'study', capacityMinutes: dailyMinutes, tasks })
  }

  // Anything the study days could not hold is deferred — shown honestly.
  for (let i = qi; i < queue.length; i++) {
    const { t } = queue[i]
    deferred.push({
      topicId: t.id,
      title: `${t.chapterTitle} · ${t.title}`,
      reason:
        'Not enough time at your current daily minutes. Raise your daily time, move the exam date, or study it alongside the normal learning path.'
    })
  }

  // ---- final buffer days (revision + mocks) ----------------------------------
  for (let b = 0; b < bufferDays; b++) {
    const d = studyDays + b
    const tasks: PlanTask[] = []
    if (b === bufferDays - 1 && coveredTopics.length > 0) {
      const weakest = weakestFirst.filter(({ t }) => coveredTopics.includes(t.id)).slice(0, 3)
      tasks.push({
        kind: 'final_revision',
        topicId: weakest[0]?.t.id ?? null,
        title: 'Final revision — your weakest topics',
        estMinutes: dailyMinutes,
        reason: `The day before the exam: revise your weakest topics (${weakest.map(({ t }) => t.title).join(', ')}) — no new material today.`,
        href: weakest[0] ? `/student/learn?topic=${weakest[0].t.id}` : '/student/learn'
      })
    } else {
      const chapterToMock = [...mockedChapters.keys()][b % Math.max(1, mockedChapters.size)]
      const chapterTopic = scored.find(({ t }) => t.chapterId === chapterToMock)
      if (chapterToMock && chapterTopic) {
        tasks.push({
          kind: 'mock',
          topicId: null,
          title: `Mock — chapter test again (${chapterTopic.t.chapterTitle})`,
          estMinutes: Math.min(20, dailyMinutes),
          reason: 'Re-taking the chapter test under exam conditions shows what actually stuck.',
          href: `/student/learn?chapter=${chapterToMock}`
        })
      }
      const weak = weakestFirst.find(({ t }) => coveredTopics.includes(t.id))
      if (weak) {
        tasks.push({
          kind: 'revise',
          topicId: weak.t.id,
          title: `Revise — ${weak.t.title}`,
          estMinutes: Math.max(6, Math.min(20, dailyMinutes - 20)),
          reason: 'Spaced revision of your weakest topic in the buffer window.',
          href: `/student/learn?topic=${weak.t.id}`
        })
      }
    }
    days.push({ dayDate: dayIso(d), dayIndex: d + 1, kind: 'revision_buffer', capacityMinutes: dailyMinutes, tasks })
  }

  return { days, deferred, priorities, bufferDays }
}

// --- Honest readiness -----------------------------------------------------------

export interface ReadinessResult {
  pct: number
  band: 'Just starting' | 'Building up' | 'Nearly there' | 'Strong (evidence-based)'
  evidence: string[]
  note: string
}

const SELF_CREDIT: Record<SelfStatus, number> = { confident: 1, needs_revision: 0.55, not_sure: 0.35, not_studied: 0 }

/**
 * Evidence-weighted readiness. NOT a score prediction: it measures how much of
 * the high-priority material is covered by the student's own status + recorded
 * quiz results, and says so.
 */
export function computeReadiness(topics: TopicInput[], chapterCount: number, daysLeft: number): ReadinessResult {
  let wSum = 0
  let cSum = 0
  let confident = 0
  let mastered = 0
  let weak = 0
  let pending = 0
  for (const t of topics) {
    const p = topicPriority(t, chapterCount)
    const w = Math.max(p.score, 1)
    const selfCredit = t.selfStatus ? SELF_CREDIT[t.selfStatus] : 0
    const progressCredit = t.progressStatus === 'mastered' ? 1 : t.progressStatus === 'learning' ? 0.5 : t.progressStatus === 'needs_review' ? 0.3 : 0
    const credit = Math.max(selfCredit, progressCredit)
    wSum += w
    cSum += w * credit
    if (selfCredit === 1 || t.progressStatus === 'mastered') {
      if (t.progressStatus === 'mastered') mastered++
      else confident++
    }
    if ((t.lastScore != null && t.lastScore < 50) || t.progressStatus === 'needs_review') weak++
    if (credit === 0) pending++
  }
  const pct = wSum === 0 ? 0 : Math.round((cSum / wSum) * 100)
  const band = pct < 40 ? 'Just starting' : pct < 65 ? 'Building up' : pct < 85 ? 'Nearly there' : 'Strong (evidence-based)'
  const evidence = [
    `${confident} topic${confident === 1 ? '' : 's'} you marked confident`,
    `${mastered} topic${mastered === 1 ? '' : 's'} mastered in level-check quizzes`,
    weak > 0 ? `${weak} topic${weak === 1 ? '' : 's'} with weak recent quiz evidence` : 'no weak quiz evidence on record',
    `${pending} topic${pending === 1 ? '' : 's'} with no study evidence yet`,
    `${daysLeft} day${daysLeft === 1 ? '' : 's'} of planned study left`
  ]
  return {
    pct,
    band,
    evidence,
    note:
      'This is a coverage estimate from your self-assessment and recorded quiz results — NOT a score prediction. It shows how much of the high-priority material is backed by evidence, and it moves as you study.'
  }
}
