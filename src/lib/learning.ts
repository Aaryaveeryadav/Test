import 'server-only'
import { chatJson, OllamaError } from '@/lib/ai/ollama'
import { retrievePassages, type RetrievedPassage } from '@/lib/retrieval'

/**
 * Learning engine: progressive topic teaching (easy → medium → hard with a
 * quiz at every level), chapter/subject tests, and pop quizzes after a tutor
 * answer. Every generation is grounded in approved material (RAG passages)
 * and has a deterministic fallback so the flow keeps working when the local
 * model is offline — never a cloud model.
 */

export type LearnLevel = 'easy' | 'medium' | 'hard'
export const LEVEL_ORDER: LearnLevel[] = ['easy', 'medium', 'hard']

const LEVEL_TEXT: Record<LearnLevel, string> = {
  easy: 'FIRST EXPOSURE — plain, student-friendly language, one everyday example, no jargon. Build the core idea step by step.',
  medium: 'SECOND PASS — connect the idea to related concepts, add the standard terminology, one worked example, common mistakes.',
  hard: 'EXAM LEVEL — board-exam depth: precise definitions, edge cases, a multi-step worked problem, and how marks are typically earned.'
}

const LEVEL_FALLBACK_INTRO: Record<LearnLevel, string> = {
  easy: 'Here is a first, simple look at this topic from your approved material:',
  medium: 'Going a level deeper — how the ideas connect, straight from your approved material:',
  hard: 'Exam-level detail from your approved material:'
}

export interface GroundedExplanation {
  markdown: string
  offline: boolean
}

/** Explain a topic at the requested level, grounded in approved passages. */
export async function explainTopic(opts: {
  boardName: string
  grade: number
  subjectName: string
  chapterTitle: string
  chapterNumber: number | null
  topicTitle: string
  topicDescription?: string | null
  level: LearnLevel
  differentAngle: boolean
  previousSummary?: string | null
  subjectId: string
  chapterId: string | null
  excludeTopicIds: string[]
  schoolId: string
}): Promise<GroundedExplanation> {
  const { passages } = await retrievePassages({
    query: `${opts.topicTitle} ${opts.chapterTitle} ${opts.subjectName}`,
    subjectId: opts.subjectId,
    schoolId: opts.schoolId,
    chapterId: opts.chapterId,
    excludeTopicIds: opts.excludeTopicIds,
    matchCount: 4
  })

  const passageBlock = passages.length
    ? `APPROVED MATERIAL (use ONLY this for facts; do not invent syllabus content):\n${passages
        .map((p, i) => `[M${i + 1}] ${p.content.slice(0, 900)}`)
        .join('\n---\n')}`
    : 'APPROVED MATERIAL: none found. Teach only the concept named in the topic title using general curriculum knowledge, and say the textbook extract was unavailable.'

  const angle = opts.differentAngle
    ? `The student did NOT understand the previous explanation:\n"""\n${(opts.previousSummary ?? '').slice(0, 700)}\n"""\nExplain the SAME concept a DIFFERENT way (new analogy, different order, or a visual description). Then offer one small practice task before the next check.`
    : 'Teach it fresh.'

  const system = `You are "Kritin Sahayak", a patient school tutor for ${opts.boardName} Class ${opts.grade} ${opts.subjectName}. Teaching level: ${opts.level.toUpperCase()}. ${LEVEL_TEXT[opts.level]}
Rules: stay inside the topic; be honest when something is beyond the approved material; readable Unicode maths (no LaTeX commands); end with one short "Quick check" question the student can answer mentally.
Output ONLY JSON: {"explanation_md": "markdown, 200-400 words"}`

  const user = `Topic: ${opts.topicTitle}${opts.topicDescription ? ` (${opts.topicDescription})` : ''}
Chapter: ${opts.chapterNumber != null ? `${opts.chapterNumber}. ` : ''}${opts.chapterTitle}
${angle}

${passageBlock}`

  try {
    const parsed = await chatJson(system, user, { temperature: 0.4 })
    const md = String(parsed.explanation_md ?? '').trim()
    if (md.length > 40) return { markdown: md, offline: false }
    throw new OllamaError('Empty explanation', 'error')
  } catch (err) {
    if (!(err instanceof OllamaError)) throw err
    return { markdown: fallbackExplanation(opts, passages), offline: true }
  }
}

/** Deterministic grounded explanation used when the local model is offline. */
function fallbackExplanation(
  opts: { level: LearnLevel; topicTitle: string; chapterTitle: string; subjectName: string },
  passages: RetrievedPassage[]
): string {
  if (passages.length === 0) {
    return `The local model is offline right now, so here is a plain outline for **${opts.topicTitle}** (${opts.subjectName}, chapter "${opts.chapterTitle}"):

1. Read the topic in your textbook and note the key terms.
2. Try to state the main idea in one sentence.
3. Come back when the model is online for a full taught explanation and level checks.`
  }
  const parts = passages.slice(0, 3).map((p, i) => `**From your approved material (${i + 1})**${p.page_number ? ` — page ${p.page_number}` : ''}\n\n${p.content.slice(0, 700).trim()}`)
  return `${LEVEL_FALLBACK_INTRO[opts.level]}

${parts.join('\n\n---\n\n')}

*(The local model is offline, so this is the raw approved extract rather than a taught explanation — the level check still works.)*`
}

export interface GeneratedQuestion {
  prompt: string
  options: string[] | null
  correct_index: number | null
  model_answer: string
  explanation: string
  topicTitle: string | null
  /** Suggested marks (1 for MCQ shapes, 2 for theory) — honoured by the paper builder. */
  marks?: number
}

/** Generate quiz questions (MCQ preferred) for the given topic set and level. */
export async function generateQuizQuestions(opts: {
  count: number
  boardName: string
  grade: number
  subjectName: string
  chapterTitle: string | null
  topicTitles: string[]
  level?: LearnLevel
  kind: 'topic' | 'chapter' | 'subject' | 'pop'
  sourceQuestion?: string | null
  sourceAnswer?: string | null
  subjectId: string
  chapterId: string | null
  excludeTopicIds: string[]
  schoolId: string
}): Promise<{ questions: GeneratedQuestion[]; offline: boolean }> {
  const query = opts.kind === 'pop' ? `${opts.sourceQuestion ?? ''} ${opts.topicTitles.join(' ')}` : opts.topicTitles.join(' ')
  const { passages } = await retrievePassages({
    query: query.slice(0, 400) || opts.subjectName,
    subjectId: opts.subjectId,
    schoolId: opts.schoolId,
    chapterId: opts.chapterId,
    excludeTopicIds: opts.excludeTopicIds,
    matchCount: 5
  })

  const passageBlock = passages.length
    ? `APPROVED MATERIAL (questions must be answerable from this where possible):\n${passages
        .map((p, i) => `[M${i + 1}] ${p.content.slice(0, 700)}`)
        .join('\n---\n')}`
    : 'APPROVED MATERIAL: none found — set straightforward curriculum questions for the listed topics.'

  const system = `You are "Kritin Sahayak", setting a short check for a ${opts.boardName} Class ${opts.grade} ${opts.subjectName} student.${opts.level ? ` Difficulty level: ${opts.level.toUpperCase()} (${LEVEL_TEXT[opts.level]})` : ''}.
${opts.kind === 'pop' ? 'These questions check whether the student understood the tutor answer they just read.' : 'These questions check topic understanding.'}
Rules: exactly ${opts.count} questions; each question tied to one of the listed topics (field "topic"); prefer 4-option multiple choice ("options" array + "correct_index" 0-3); when a short answer is better, leave options null and give a crisp "model_answer" (max 25 words) plus "key_words" grading hints; every question needs a one-line "explanation".
Output ONLY JSON: {"questions": [{"prompt": "...", "options": ["A","B","C","D"] or null, "correct_index": 2, "model_answer": "...", "explanation": "...", "topic": "topic title"}]}`

  const user = `Topics covered: ${opts.topicTitles.join('; ') || opts.subjectName}
${opts.kind === 'pop' && opts.sourceAnswer ? `TUTOR ANSWER THE STUDENT JUST READ:\n"""\n${(opts.sourceAnswer ?? '').slice(0, 1200)}\n"""` : ''}

${passageBlock}`

  try {
    const parsed = await chatJson(system, user, { temperature: 0.5 })
    const raw = Array.isArray(parsed.questions) ? parsed.questions : []
    const questions: GeneratedQuestion[] = []
    for (const item of raw.slice(0, opts.count)) {
      if (!item || typeof item !== 'object') continue
      const q = item as Record<string, unknown>
      const prompt = String(q.prompt ?? '').trim()
      if (prompt.length < 6) continue
      const options = Array.isArray(q.options)
        ? q.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 6)
        : null
      const ci = Number(q.correct_index)
      const modelAnswer = String(q.model_answer ?? '').trim().slice(0, 400)
      if (options && options.length >= 2) {
        questions.push({
          prompt: prompt.slice(0, 600),
          options,
          correct_index: Number.isInteger(ci) && ci >= 0 && ci < options.length ? ci : null,
          model_answer: modelAnswer,
          explanation: String(q.explanation ?? '').trim().slice(0, 600),
          topicTitle: q.topic ? String(q.topic).slice(0, 120) : null
        })
      } else if (modelAnswer) {
        questions.push({
          prompt: prompt.slice(0, 600),
          options: null,
          correct_index: null,
          model_answer: modelAnswer,
          explanation: String(q.explanation ?? '').trim().slice(0, 600),
          topicTitle: q.topic ? String(q.topic).slice(0, 120) : null
        })
      }
    }
    if (questions.length === 0) throw new OllamaError('No usable questions', 'error')
    return { questions, offline: false }
  } catch (err) {
    if (!(err instanceof OllamaError)) throw err
    if (passages.length === 0) {
      throw new OllamaError(
        'The local model is offline and there is no approved material to build a fallback quiz from. Add or index material for this chapter, or try again when the model server is running.',
        'offline'
      )
    }
    return { questions: buildOfflineQuiz(passages, opts.count, opts.level, opts.topicTitles[0] ?? null), offline: true }
  }
}

/**
 * Deterministic fallback quiz: fill-in-the-blank MCQs built from approved
 * passages. Key terms (numbers with units, proper nouns, definition phrases)
 * are blanked; distractors come from same-shape terms in the same material.
 *
 * Sentence and term filters keep junk out: PDF-extraction debris (bare "n"
 * bullets, equation tags, glued heading numbers like "Equations1.1"), section
 * labels ("QUESTIONS", "EXERCISES"), heading-glue runs ("What you have learnt"),
 * and sentence-start function-word fragments ("That is") never become answers.
 */
const CLOZE_STOP_STARTS = new Set([
  'This', 'The', 'There', 'That', 'What', 'When', 'Where', 'Which', 'These', 'Those',
  'Their', 'Because', 'It', 'Its', 'If', 'But', 'And', 'Or', 'So', 'Also', 'Then',
  'Thus', 'Hence', 'However', 'Besides', 'Let', 'You', 'We', 'They', 'She', 'He',
  'His', 'Her', 'First', 'Next', 'Now', 'Such', 'Each', 'Every', 'Both', 'Some',
  'All', 'Any', 'More', 'Most', 'Many', 'One', 'Two', 'Three', 'Fig', 'Figure',
  'Questions', 'Question', 'Exercise', 'Exercises', 'Notes', 'Chapter', 'Answer', 'Answers'
])

function clozeSentenceOk(s: string): boolean {
  if (s.length < 50 || s.length > 240) return false
  if (!/[.!?]$/.test(s)) return false // must read as a finished sentence
  if (/\(\d+(\.\d+)*\)/.test(s)) return false // equation tags like (11.15)
  if (/\b[A-Za-z]+\d/.test(s)) return false // glued heading numbers ("Equations1.1")
  if (/\b(2024-25|2025-26|P\.T\.O\.)\b/.test(s)) return false // page stamps
  // Heading glue: a declarative sentence that opens like a heading or a
  // question banner (e.g. "What you have learnt A complete chemical equation
  // represents…" — a summary heading glued to the next sentence by a lost
  // newline). Questions ending in "?" are real sentences and stay.
  if (/^(What|That|These|Those|Let)\b/.test(s) && !s.endsWith('?')) return false
  return true
}

function clozeSentenceTerms(s: string): string[] {
  const out: string[] = []
  for (const m of s.matchAll(/\b(\d+(?:\.\d+)?\s?(?:%|km|kg|g|cm|mm|m|s|ms|J|W|V|A|N|°C|Hz|mol|L)?)\b/g)) {
    if (m[1].trim().length >= 2) out.push(m[1].trim())
  }
  for (const m of s.matchAll(/\b([A-Z][a-z]+(?:\s+[a-z]+){0,2})\b/g)) {
    const first = m[1].split(/\s+/)[0]
    if (m[1].length > 3 && !CLOZE_STOP_STARTS.has(first)) out.push(m[1])
  }
  return out
}

function clozeQuizFromPassages(passages: RetrievedPassage[], count: number, defaultTopic: string | null): GeneratedQuestion[] {
  const terms = new Set<string>()
  const sentences: string[] = []
  for (const p of passages) {
    for (const rawSentence of p.content.split(/(?<=[.!?])\s+/)) {
      const s = rawSentence.trim().replace(/\s+/g, ' ')
      if (!clozeSentenceOk(s)) continue
      sentences.push(s)
      for (const t of clozeSentenceTerms(s)) terms.add(t)
    }
  }
  const termList = [...terms].filter((t) => t.length >= 3)
  const out: GeneratedQuestion[] = []
  const usedSentences = new Set<string>()
  for (const s of sentences) {
    if (out.length >= count) break
    if (usedSentences.has(s)) continue
    const candidates = clozeSentenceTerms(s)
    if (candidates.length === 0) continue
    // Prefer a term that sits mid-sentence: the blanked sentence then still
    // reads as a sensible question ("Water freezes at 0 °C" → "Water freezes
    // at ______"). Sentence-start terms are the last resort.
    const answer = candidates.find((t) => s.indexOf(t) > 0) ?? candidates[0]
    if (!answer) continue
    // Distractors: prefer same word-count terms (grammatically plausible),
    // then any other term from the same material.
    const answerWords = answer.split(/\s+/).length
    const pool = termList.filter((t) => t !== answer)
    const sameShape = pool.filter((t) => t.split(/\s+/).length === answerWords)
    const rest = pool.filter((t) => !sameShape.includes(t))
    const orderedPool = [...sameShape, ...rest]
    if (orderedPool.length < 3) continue
    const picks: string[] = []
    while (picks.length < 3 && orderedPool.length > 0) {
      const idx = Math.floor(Math.random() * orderedPool.length)
      const t = orderedPool.splice(idx, 1)[0]
      if (!picks.includes(t)) picks.push(t)
    }
    if (picks.length < 3) continue
    const options = [answer, ...picks]
    // deterministic shuffle by hash so options are not always first
    const seed = [...s].reduce((a, c) => a + c.charCodeAt(0), 0)
    const ordered = options.map((o, i) => ({ o, k: (seed * (i + 3)) % 97 })).sort((a, b) => a.k - b.k).map((x) => x.o)
    const correctIndex = ordered.indexOf(answer)
    usedSentences.add(s)
    out.push({
      prompt: `Fill in the blank: “${s.replace(answer, '______')}”`,
      options: ordered,
      correct_index: correctIndex,
      model_answer: answer,
      explanation: `From your approved material: “${s.slice(0, 200)}”`,
      topicTitle: defaultTopic
    })
  }
  return out
}

/**
 * Offline practice builder used when the local model is unreachable — a MIX of
 * question shapes modelled on the board papers already in the platform (Section
 * A MCQs, short-answer theory), so offline fill is no longer only
 * fill-in-the-blank. All shapes are grounded in approved passages:
 *  - cloze MCQ (1 mark) — key term blanked, same-shape distractors (existing);
 *  - True/False MCQ (1 mark) — sentence rendered as-is (True) or with a
 *    same-shape term swapped in (False); auto-gradable;
 *  - short-note theory (2 marks) — "Write a short note on / Explain in brief"
 *    built on a distinctive term, model answer = the grounded sentences;
 *    auto-gradable via gradeShortAnswer.
 * Level scales complexity: easy prefers shorter sentences, hard prefers longer
 * ones (relaxed when material runs out — the paper is never padded with junk).
 */
export function buildOfflineQuiz(
  passages: RetrievedPassage[],
  count: number,
  level?: 'easy' | 'medium' | 'hard',
  defaultTopic: string | null = null
): GeneratedQuestion[] {
  const terms = new Set<string>()
  const sentences: string[] = []
  for (const p of passages) {
    for (const rawSentence of p.content.split(/(?<=[.!?])\s+/)) {
      const s = rawSentence.trim().replace(/\s+/g, ' ')
      if (!clozeSentenceOk(s)) continue
      sentences.push(s)
      for (const t of clozeSentenceTerms(s)) terms.add(t)
    }
  }
  const termList = [...terms].filter((t) => t.length >= 3)
  const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7)

  // Level filter: honest complexity scaling, relaxed when material is scarce.
  const byLevel = (s: string) => {
    if (level === 'easy') return s.length <= 160
    if (level === 'hard') return s.length >= 120
    return true
  }
  let pool = sentences.filter(byLevel)
  if (pool.length < 4 && sentences.length >= 4) pool = sentences // too little material at that level

  // Theory candidates: informative sentences with a distinctive multi-word term.
  // Captured phrases can drag trailing function words along ("Amalgam is an");
  // cut them at the first stopword so prompts read like real questions.
  const TERM_STOP = new Set(['is', 'are', 'was', 'were', 'a', 'an', 'the', 'such', 'of', 'and', 'or', 'in', 'on', 'for', 'with', 'by', 'to', 'as', 'that', 'which', 'when', 'from', 'into', 'also', 'called', 'known'])
  const cleanTerm = (phrase: string): string => {
    const words: string[] = []
    for (const w of phrase.split(/\s+/)) {
      if (TERM_STOP.has(w.toLowerCase())) break
      words.push(w)
    }
    return words.join(' ')
  }
  const noteTerm = (s: string): string | null => {
    // A term ending in a verb is a subject+verb fragment ("Alloying improves"),
    // not a concept — notes on those read broken, so such terms are skipped.
    const VERB_TAIL = new Set(['improves', 'depends', 'occurs', 'happens', 'reacts', 'forms', 'gives', 'takes', 'contains', 'consists', 'requires', 'produces', 'helps', 'starts', 'stops', 'keeps', 'makes', 'gets', 'shows', 'carries'])
    for (const captured of clozeSentenceTerms(s)) {
      if (captured.split(/\s+/).length < 2) continue
      const cleaned = cleanTerm(captured)
      const words = cleaned.split(/\s+/)
      if (words.length >= 2 && cleaned.length >= 8 && !VERB_TAIL.has(words[words.length - 1].toLowerCase()) && s.includes(cleaned)) return cleaned
    }
    return null
  }
  const out: GeneratedQuestion[] = []
  const used = new Set<string>()
  const shapes: ('cloze' | 'tf' | 'note')[] = level === 'easy' ? ['cloze', 'tf', 'cloze', 'note'] : ['cloze', 'note', 'tf', 'cloze', 'note']
  let shapeIdx = 0

  const mkCloze = (s: string): GeneratedQuestion | null => {
    const candidates = clozeSentenceTerms(s)
    if (candidates.length === 0) return null
    // Only blank a mid-sentence term — blanking the sentence's subject produces
    // broken prompts ("______ used to obtain…"); such sentences are skipped.
    const answer = candidates.find((t) => s.indexOf(t) > 0)
    if (!answer) return null
    const answerWords = answer.split(/\s+/).length
    const poolT = termList.filter((t) => t !== answer)
    const sameShape = poolT.filter((t) => t.split(/\s+/).length === answerWords)
    const rest = poolT.filter((t) => !sameShape.includes(t))
    const orderedPool = [...sameShape, ...rest]
    if (orderedPool.length < 3) return null
    const picks: string[] = []
    while (picks.length < 3 && orderedPool.length > 0) {
      const idx = Math.floor(Math.random() * orderedPool.length)
      const t = orderedPool.splice(idx, 1)[0]
      if (!picks.includes(t)) picks.push(t)
    }
    if (picks.length < 3) return null
    const options = [answer, ...picks]
    const seed = hash(s)
    const ordered = options.map((o, i) => ({ o, k: (seed * (i + 3)) % 97 })).sort((a, b) => a.k - b.k).map((x) => x.o)
    return {
      prompt: `Fill in the blank: “${s.replace(answer, '______')}”`,
      options: ordered,
      correct_index: ordered.indexOf(answer),
      model_answer: answer,
      explanation: `From your approved material: “${s.slice(0, 200)}”`,
      topicTitle: defaultTopic,
      marks: 1
    }
  }

  const mkTrueFalse = (s: string): GeneratedQuestion | null => {
    const candidates = clozeSentenceTerms(s).map((t) => cleanTerm(t)).filter((t) => t.length >= 3 && s.includes(t))
    if (candidates.length === 0) return null
    const answer = candidates.find((t) => s.indexOf(t) > 0) ?? candidates[0]
    if (!answer) return null
    const asFalse = hash(s) % 2 === 1
    if (!asFalse) {
      return {
        prompt: `True or False: “${s}”`,
        options: ['True', 'False'],
        correct_index: 0,
        model_answer: 'True',
        explanation: `From your approved material: “${s.slice(0, 200)}”`,
        topicTitle: defaultTopic,
        marks: 1
      }
    }
    const answerWords = answer.split(/\s+/).length
    const swap = termList
      .map((t) => cleanTerm(t))
      .find((t) => t !== answer && t.split(/\s+/).length === answerWords && s.includes(answer))
    if (!swap || !s.includes(answer)) return null
    return {
      prompt: `True or False: “${s.replace(answer, swap)}”`,
      options: ['True', 'False'],
      correct_index: 1,
      model_answer: `False — the approved material says: “${s.slice(0, 200)}”`,
      explanation: `The statement swapped “${answer}” for “${swap}”.`,
      topicTitle: defaultTopic,
      marks: 1
    }
  }

  const mkNote = (s: string): GeneratedQuestion | null => {
    const term = noteTerm(s)
    if (!term) return null
    const next = sentences[sentences.indexOf(s) + 1]
    const body = next && next.length <= 240 ? `${s} ${next}` : s
    if (body.length > 500) return null
    const stem = ['Write a short note on', 'Explain in brief', 'What do you know about'][hash(term) % 3]
    return {
      prompt: `${stem} ${term}.`,
      options: null,
      correct_index: null,
      model_answer: body,
      explanation: `Grounded in your approved material.`,
      topicTitle: defaultTopic,
      marks: 2
    }
  }

  for (const s of pool) {
    if (out.length >= count) break
    if (used.has(s)) continue
    const shape = shapes[shapeIdx++ % shapes.length]
    const q = shape === 'cloze' ? mkCloze(s) : shape === 'tf' ? mkTrueFalse(s) : mkNote(s)
    if (!q) continue
    used.add(s)
    out.push(q)
  }
  // Fill any remaining slots with cloze from unused sentences.
  for (const s of pool) {
    if (out.length >= count) break
    if (used.has(s)) continue
    const q = mkCloze(s)
    if (!q) continue
    used.add(s)
    out.push(q)
  }
  return out
}

/** Deterministic short-answer grading: keyword overlap with the model answer. */
export function gradeShortAnswer(modelAnswer: string, studentAnswer: string): boolean {
  const normalize = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  const modelWords = new Set(normalize(modelAnswer))
  if (modelWords.size === 0) return studentAnswer.trim().length > 0
  const studentWords = normalize(studentAnswer)
  if (studentWords.length === 0) return false
  const hits = studentWords.filter((w) => modelWords.has(w)).length
  return hits / modelWords.size >= 0.5 || studentWords.filter((w) => modelWords.has(w)).length >= Math.min(3, modelWords.size)
}
