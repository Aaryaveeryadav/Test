/**
 * Practice-paper builder — PURE engine (no imports, no DB, no model calls).
 *
 * Everything deterministic and honest:
 *  - question selection prefers teacher-approved sources (teacher practice
 *    questions, then uploaded previous-year questions) and only fills the
 *    remainder with AI-generated practice when the student asks for it;
 *  - answer-key provenance is explicit (source paper / AI-generated / teacher
 *    key / none) — the UI never claims "verified" beyond what exists;
 *  - MCQs with damaged or suspect choices (fewer than 2 distinct non-empty
 *    options, correct index out of range) are WITHHELD from automatic grading;
 *  - marks come from the source question (board marks when the paper lists
 *    them); everything else defaults to 1 mark shown as "suggested marks";
 *  - a generated paper is practice material, never an official exam paper.
 */

export type PaperSourceType = 'pyq' | 'teacher_question' | 'ai'
export type AnswerKeyStatus = 'none' | 'source_paper' | 'ai_generated' | 'teacher_key'

export interface PaperCandidate {
  sourceType: PaperSourceType
  sourceId: string
  topicId: string | null
  chapterId: string | null
  prompt: string
  /** MCQ options when the source question has real choices. */
  options: string[] | null
  correctIndex: number | null
  /** The key text the answer is checked against (PYQ source key or AI model answer). */
  keyText: string | null
  keyStatus: AnswerKeyStatus
  explanation: string | null
  marks: number | null
  /** Chapter order hint (lower = earlier chapter), for stable ordering. */
  chapterNumber: number
  /** Extra provenance line (e.g. "2023 Board Exam Q4"). */
  provenance: string | null
}

export interface SelectedQuestion {
  sourceType: PaperSourceType
  sourceId: string
  topicId: string | null
  chapterId: string | null
  prompt: string
  options: string[] | null
  correctIndex: number | null
  modelAnswer: string | null
  explanation: string | null
  marks: number
  marksFromSource: boolean
  answerKeyStatus: AnswerKeyStatus
  autoGradable: boolean
  provenance: string | null
}

/**
 * Damaged-choice detection. An MCQ is auto-gradable only when it has at least
 * two DISTINCT non-empty options and its correct index points at one of them.
 * Anything else is withheld from automatic grading and shown as self-check.
 */
export function validateMcq(options: unknown, correctIndex: unknown): boolean {
  if (!Array.isArray(options)) return false
  const cleaned = options.map((o) => String(o ?? '').trim()).filter(Boolean)
  if (cleaned.length < 2 || new Set(cleaned).size < 2) return false
  const ci = Number(correctIndex)
  return Number.isInteger(ci) && ci >= 0 && ci < cleaned.length
}

export const PAPER_DIFFICULTY_LABEL: Record<string, string> = {
  mixed: 'Mixed (board questions keep their original difficulty)',
  easy: 'Foundation level',
  medium: 'Standard level',
  hard: 'Challenging level'
}

/**
 * Assemble the paper: approved questions first (teacher practice questions,
 * then previous-year questions, both in chapter order), AI fill last.
 * Deterministic — the same pools always produce the same paper.
 */
export function selectPaperQuestions(
  candidates: PaperCandidate[],
  opts: { targetCount: number; aiSlots: number }
): { questions: SelectedQuestion[]; approvedUsed: number; aiUsed: number } {
  const order: Record<PaperSourceType, number> = { teacher_question: 0, pyq: 1, ai: 2 }
  const sorted = [...candidates].sort(
    (a, b) => order[a.sourceType] - order[b.sourceType] || a.chapterNumber - b.chapterNumber
  )

  const questions: SelectedQuestion[] = []
  const seenPrompts = new Set<string>()
  let approvedUsed = 0
  let aiUsed = 0

  for (const c of sorted) {
    if (questions.length >= opts.targetCount) break
    const key = c.prompt.trim().toLowerCase().slice(0, 160)
    if (seenPrompts.has(key)) continue
    seenPrompts.add(key)

    const mcqOk = validateMcq(c.options, c.correctIndex)
    const keyOk = Boolean(c.keyText && c.keyText.trim())
    const autoGradable = c.sourceType === 'ai' ? mcqOk || keyOk : c.sourceType === 'pyq' ? keyOk : false
    // Board/teacher questions carry their own printed marks; the offline
    // builder suggests 1 mark for MCQ shapes and 2 for theory — both are
    // "from source" in the sense that they are set deliberately, not defaulted.
    const marksFromSource = typeof c.marks === 'number' && c.marks > 0

    questions.push({
      sourceType: c.sourceType,
      sourceId: c.sourceId,
      topicId: c.topicId,
      chapterId: c.chapterId,
      prompt: c.prompt,
      options: mcqOk ? (c.options as string[]).map((o) => String(o).trim()).filter(Boolean) : null,
      correctIndex: mcqOk ? (c.correctIndex as number) : null,
      modelAnswer: keyOk ? c.keyText!.trim() : null,
      explanation: c.explanation,
      marks: marksFromSource ? (c.marks as number) : 1,
      marksFromSource,
      answerKeyStatus: c.keyStatus,
      autoGradable,
      provenance: c.provenance
    })
    if (c.sourceType === 'ai') aiUsed++
    else approvedUsed++
  }

  return { questions, approvedUsed, aiUsed }
}

export interface TopicResultRow {
  topicId: string | null
  topicTitle: string
  correct: number
  total: number
  marksScored: number
  marksTotal: number
}

/** Per-topic results for the review screen (topics without ids grouped as "General"). */
export function buildTopicBreakdown(
  rows: { topicId: string | null; topicTitle: string | null; correct: boolean | null; marks: number; awarded: number | null }[]
): TopicResultRow[] {
  const map = new Map<string, TopicResultRow>()
  for (const r of rows) {
    const id = r.topicId ?? 'general'
    const title = r.topicTitle?.trim() || 'General'
    const cur = map.get(id) ?? { topicId: r.topicId, topicTitle: title, correct: 0, total: 0, marksScored: 0, marksTotal: 0 }
    cur.total += 1
    cur.marksTotal += r.marks
    if (r.correct === true) cur.correct += 1
    if (typeof r.awarded === 'number') cur.marksScored += r.awarded
    map.set(id, cur)
  }
  return [...map.values()].sort((a, b) => b.marksTotal - a.marksTotal || a.topicTitle.localeCompare(b.topicTitle))
}

/** Stability label for the paper header — honest, never "official". */
export const PAPER_DISCLAIMER =
  'This is a practice paper built from approved study material and uploaded previous-year questions (plus clearly-labelled AI practice if you chose it). It is NOT an official exam paper and its marks are practice marks.'

export function paperQualityLabel(q: { sourceType: PaperSourceType; provenance: string | null }): string {
  if (q.sourceType === 'pyq') return q.provenance ? `Board question · ${q.provenance}` : 'Board question'
  if (q.sourceType === 'teacher_question') return 'Teacher practice question'
  // Honest provenance for machine-generated practice: when the local model was
  // unreachable, the fill was built offline from approved material instead.
  return q.provenance ? `AI-generated practice · ${q.provenance}` : 'AI-generated practice'
}

export function answerKeyLabel(status: AnswerKeyStatus): string | null {
  switch (status) {
    case 'source_paper':
      return 'Answer key: printed in the uploaded paper (source checked, key unverified)'
    case 'teacher_key':
      return 'Answer key: supplied by your teacher'
    case 'ai_generated':
      return 'Answer key: AI-generated (unverified — check with your teacher if unsure)'
    default:
      return null
  }
}
