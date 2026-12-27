import 'server-only'
import { chatJson, OllamaError } from '@/lib/ai/ollama'
import { parseDiagram } from '@/lib/ai/diagram-schema'
import { retrievePassages, type RetrievedPassage } from '@/lib/retrieval'
import { createAdminClient } from '@/lib/supabase/admin'
import { SOLVE_INSTRUCTIONS } from '@/lib/ai/solve-policy'
import { trySolveMath, fStr, type Solved } from '@/lib/math-solver'
import tutorPromptJson from '../../../scripts/tutor-prompt.json'
import { renderApproachesMarkdown, type StoredApproach } from '@/lib/answer-format'
import { questionKey } from '@/lib/answer-store'
import type { AnswerCase, Citation } from '@/lib/types'
import { createFlightMap, singleFlight } from '@/lib/single-flight'
import { approachesConsistent } from '@/lib/answer-agreement'

/**
 * Shared prompt + generation settings live in scripts/tutor-prompt.json (the
 * same file the offline evaluation renders — scripts/eval/lib.mjs). Edit the
 * contract THERE so the app and the eval harness can never drift apart.
 */
export const TUTOR_PROMPT_VERSION = tutorPromptJson.version
export const TUTOR_GENERATION = tutorPromptJson.generation
export const TUTOR_RETRIEVAL_SETTINGS = tutorPromptJson.retrieval

const SOURCE_LABELS: Record<string, string> = {
  textbook: 'Textbook',
  syllabus: 'Syllabus',
  teacher_notes: 'Teacher notes',
  pyq: 'Previous-year question',
  practice_question: 'Practice question'
}

export interface TutorScope {
  schoolId: string
  schoolName: string
  boardName: string
  grade: number
  subjectId: string
  subjectName: string
  chapterId: string | null
  chapterTitle: string | null
  chapterNumber: number | null
  allowedTopics: { id: string; title: string; emphasized?: boolean }[]
  excludedTopicIds: string[]
  hasAnyEnabledTopic: boolean
}

export interface TutorRequest {
  question: string
  scope: TutorScope
  history: { role: 'user' | 'assistant'; content: string }[]
}

export interface TutorResult {
  answer_case: AnswerCase
  label: string
  summary: string
  approaches: StoredApproach[]
  answer_md: string
  citations: Citation[]
  concept: string | null
  diagram: ReturnType<typeof parseDiagram>
  needs_followup: string | null
  retrieval_used: boolean
  semantic_used: boolean
  /** true when approaches 2..4 are generated separately in the background */
  more_pending?: boolean
}

const KINDS = ['derivation', 'explanation', 'verification', 'analogy'] as const

function buildSystemPrompt(scope: TutorScope, opts?: { singleApproach?: boolean }): string {
  const topics = scope.allowedTopics.length
    ? scope.allowedTopics.map((t) => (t.emphasized ? `${t.title} (emphasized by teacher)` : t.title)).join('; ')
    : 'NONE ENABLED FOR THIS SCOPE'
  const scopeLine = `board=${scope.boardName}, class=${scope.grade}, subject=${scope.subjectName}` +
    (scope.chapterTitle ? `, chapter=${scope.chapterNumber ?? ''} ${scope.chapterTitle}` : ', all chapters')

  const p = tutorPromptJson.prompt
  const sections: string[] = (tutorPromptJson as { _render_order?: string[] })._render_order ?? [
    'understanding_contract',
    'four_approach_contract',
    'answer_first_style',
    'theory_contract',
    'numerical_contract',
    'science_numerical_contract',
    'length_contract',
    'competitive_contract',
    'diagram_contract',
    'honesty_rules'
  ]
  // Fast path: when the client will fetch approaches 2..4 in the background,
  // the FIRST call only generates the best single approach (a quarter of the
  // output tokens → the student sees a complete answer far sooner). The eval
  // harness (scripts/eval/lib.mjs) always renders the full contract.
  const renderSections = opts?.singleApproach
    ? sections.map((k) => (k === 'four_approach_contract' ? 'single_approach_contract' : k))
    : sections
  const blocks = renderSections
    .map((key) => (p as unknown as Record<string, string[]>)[key]?.join('\n'))
    .filter((b): b is string => Boolean(b))
  return [
    p.identity_template.replace('{scope_line}', scopeLine).replace('{topics}', topics),
    '',
    'You must answer in exactly ONE of these cases:',
    p.answer_case_rules.join('\n'),
    '',
    ...blocks.flatMap((b) => [b, '']),
    `SOLVE POLICY (applies to every answer):`,
    SOLVE_INSTRUCTIONS.map((r, i) => `${i + 1}. ${r}`).join('\n'),
    '',
    p.output_schema
  ].join('\n')
}

function buildUserPrompt(
  req: TutorRequest,
  passages: RetrievedPassage[],
  scope: TutorScope,
  chapterTitles: Map<string, string>,
  extra?: string
): string {
  const history = req.history.length
    ? `CONVERSATION SO FAR:\n${req.history
        .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content.slice(0, tutorPromptJson.retrieval.history_char_cap)}`)
        .join('\n')}\n\n`
    : ''

  const passageBlock = passages.length
    ? `RETRIEVED PASSAGES from approved material (cite as [S#]):\n` +
      passages
        .map((p, i) => {
          const chapterLabel = p.chapter_id ? chapterTitles.get(p.chapter_id) ?? null : null
          const meta = `[S${i + 1}] source: ${SOURCE_LABELS[p.source_type] ?? p.source_type} — "${p.source_title}"` +
            (chapterLabel ? `, chapter ${chapterLabel}` : '') +
            (p.page_number != null ? `, page ${p.page_number}` : '') +
            (p.exam_year != null ? `, year ${p.exam_year}` : '') +
            (p.question_no ? `, question ${p.question_no}` : '') +
            `, approved`
          return `${meta}\n${p.content.slice(0, 900)}`
        })
        .join('\n---\n') +
      `\n\n`
    : `RETRIEVED PASSAGES: none. Do NOT cite anything and do NOT claim any book or paper covers this.\n\n`

  return `${history}${passageBlock}${extra ? extra + '\n\n' : ''}STUDENT QUESTION: ${req.question}`
}

async function loadCitationContext(scope: TutorScope): Promise<{ chapterTitles: Map<string, string> }> {
  const admin = createAdminClient()
  const { data: chapters } = await admin
    .from('chapters')
    .select('id, title, number')
    .eq('subject_id', scope.subjectId)
  return { chapterTitles: new Map((chapters ?? []).map((c) => [c.id, `${c.number}. ${c.title}`])) }
}

// ---------------------------------------------------------------------------
// Detail tier (item: "automatically adjust answer length")
//
// The student's wording and any marks cue decide how much the model should
// write; the tier maps to an output-token ceiling passed to the model call so
// a one-mark definition can never grow into a four-approach essay.
// ---------------------------------------------------------------------------

export type DetailTier = 'brief' | 'standard' | 'extended'

export function estimateDetailTier(question: string): { tier: DetailTier; marks: number | null } {
  const q = question.toLowerCase()
  const marksMatch = /\b([1-6])\s*(?:marks?|m)\b/.exec(q)
  const marks = marksMatch ? Math.min(6, Number(marksMatch[1])) : null
  if (
    /\b(brief|short|concise|in short|one line|in one line|quick|just (?:the )?answer|only (?:the )?answer|to the point)\b/.test(q) ||
    marks === 1
  ) {
    return { tier: 'brief', marks }
  }
  if (
    /\b(detail(?:ed)?|in detail|long answer|long note|elaborate|expanded|deep(?:ly)?|complete(?:ly)?|thorough|step by step|full solution|explain everything)\b/.test(q) ||
    (marks !== null && marks >= 4)
  ) {
    return { tier: 'extended', marks }
  }
  return { tier: 'standard', marks }
}

const TIER_NUM_PREDICT: Record<DetailTier, number> = {
  brief: 512,
  standard: 1536,
  extended: 2300
}

/** Deterministic result for questions the exact solver handled. */
function buildMathResult(math: Solved, _scope: TutorScope): TutorResult {
  const steps = (extra: string[]): StoredApproach => ({
    label: 'Exact solution (deterministic maths solver)',
    kind: 'derivation',
    steps: extra,
    answer: math.answer
  })
  const verify: StoredApproach = {
    label: 'Substitution check',
    kind: 'verification',
    steps: [math.verification],
    answer: math.answer
  }
  const summary =
    math.kind === 'arithmetic'
      ? `The result is ${math.answer}.`
      : math.kind === 'no_solution'
        ? 'There is no solution — here is exactly why.'
        : math.kind === 'infinite_solutions'
          ? 'Every value of the unknown(s) satisfies this — infinitely many solutions.'
          : `The solution is ${math.answer}.`
  const approaches = [steps(math.steps), verify]
  const md = renderApproachesMarkdown(summary, approaches, [])
  return {
    answer_case: 'application',
    label: 'Solved exactly — checked maths solver',
    summary,
    approaches,
    answer_md: md,
    citations: [],
    concept: `Class 10 Mathematics — ${math.kind}`,
    diagram: null,
    needs_followup: null,
    retrieval_used: false,
    semantic_used: false
  }
}

/** Normalizes model approaches into StoredApproach shape with hard caps. */
function coerceApproaches(raw: unknown): StoredApproach[] {
  if (!Array.isArray(raw)) return []
  const out: StoredApproach[] = []
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue
    const a = item as Record<string, unknown>
    const label = String(a.label ?? '').trim().slice(0, 120)
    const kindRaw = String(a.kind ?? 'explanation').toLowerCase() as StoredApproach['kind']
    const kind: StoredApproach['kind'] = KINDS.includes(kindRaw) ? kindRaw : 'explanation'
    const steps = (Array.isArray(a.steps) ? a.steps : [String(a.steps ?? '')])
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 16)
      .map((s) => s.slice(0, 1200))
    if (!label && steps.length === 0) continue
    out.push({
      label: label || `Approach ${out.length + 1}`,
      kind,
      steps,
      answer: String(a.answer ?? '').trim().slice(0, 2000)
    })
  }
  return out
}

export { renderApproachesMarkdown } from '@/lib/answer-format'

function citationLabel(c: Citation): string {
  return [c.source_title, c.chapter ?? '', c.page_number ? `p.${c.page_number}` : '', c.exam_year ? String(c.exam_year) : '']
    .filter(Boolean)
    .join(', ')
}

// ---------------------------------------------------------------------------
// Curriculum-relevance guardrail (deterministic, no model call needed)
//
// Students may only ask about their class + subject. Structural checks in the
// route already pin the request to an enabled subject/chapter; this lexical
// gate catches a question typed INSIDE the right subject that is plainly about
// something else entirely (e.g. "who won the cricket match?" while studying
// Maths). It runs ONLY when retrieval found nothing relevant: if any passage
// matched, the question is treated as on-topic and the model remains the
// authoritative classifier. Generic study phrasing is allow-listed so real
// curriculum questions are never blocked.
// ---------------------------------------------------------------------------

const GENERIC_STUDY_WORDS = new Set([
  'explain', 'definition', 'define', 'what', 'why', 'how', 'when', 'which', 'solve', 'simplify', 'prove', 'prove',
  'derive', 'derivation', 'formula', 'example', 'examples', 'sum', 'sums', 'question', 'questions', 'answer',
  'chapter', 'chapters', 'topic', 'topics', 'notes', 'summary', 'difference', 'differences', 'between', 'compare',
  'types', 'meaning', 'meanings', 'importance', 'diagram', 'diagram', 'label', 'numerical', 'numericals', 'mcq',
  'exercise', 'exercises', 'intext', 'exercise', 'board', 'exam', 'pyq', 'previous', 'year', 'marks', 'class',
  'maths', 'math', 'mathematics', 'science', 'physics', 'chemistry', 'biology', 'english', 'hindi', 'sst', 'social',
  'history', 'geography', 'civics', 'economics', 'please', 'help', 'understand', 'learn', 'revise', 'revision',
  'teach', 'tell', 'about', 'concept', 'concepts', 'law', 'laws', 'rule', 'rules', 'theorem', 'theorems', 'the',
  'and', 'for', 'with', 'from', 'into', 'does', 'did', 'can', 'you', 'give', 'show', 'list', 'write', 'short',
  'note', 'long', 'brief', 'detailed', 'easy', 'simple', 'medium', 'hard', 'grade', 'standard'
])

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((t) => t.length >= 3)
}

export function questionTouchesCurriculum(question: string, scope: TutorScope): boolean {
  const tokens = tokenize(question)
  if (tokens.length === 0) return true // too short to judge — let the model classify
  const haystack: string[] = [scope.subjectName, scope.boardName, scope.grade ? `class ${scope.grade}` : '']
  for (const t of scope.allowedTopics) haystack.push(t.title)

  const curriculumTokens = new Set<string>()
  for (const text of haystack) {
    for (const tok of tokenize(text)) curriculumTokens.add(tok)
    // also allow single words of multi-word titles ("linear", "equations")
  }
  // A question is considered on-topic when ANY of its tokens (minus generic
  // study words) appears in the enabled curriculum vocabulary.
  for (const tok of tokens) {
    if (GENERIC_STUDY_WORDS.has(tok)) continue
    if (curriculumTokens.has(tok)) return true
  }
  return false
}

/** In-flight generations for the CURRENT server instance (concurrent identical asks). */
const answerFlights = createFlightMap<string, TutorResult>()
const moreFlights = createFlightMap<string, { approaches: StoredApproach[]; retrieval_used: boolean; semantic_used: boolean }>()

/**
 * Public entry. Sequential repeats are served by the DB answer store; this
 * layer dedupes CONCURRENT identical asks (two students in the same class, or
 * one student double-tapping) so ONE model generation serves all of them.
 * Follow-up questions (with history) are never deduped — context differs.
 */
export async function answerQuestion(req: TutorRequest, opts?: { deadlineAt?: number; progressive?: boolean }): Promise<TutorResult> {
  if (req.history.length > 0) return answerQuestionDirect(req, opts)
  const key = `${req.scope.subjectId}::${questionKey(req.scope.subjectId, req.question)}::${estimateDetailTier(req.question).tier}`
  return singleFlight(answerFlights, key, () => answerQuestionDirect(req, opts))
}

async function answerQuestionDirect(
  req: TutorRequest,
  opts?: { deadlineAt?: number; progressive?: boolean }
): Promise<TutorResult> {
  const scope = req.scope

  // Deterministic scope guard: nothing enabled and no chapter → refuse without
  // calling the model at all.
  if (!scope.hasAnyEnabledTopic) {
    const md =
      `This tutor is limited to your study scope (${scope.boardName} Class ${scope.grade}, ${scope.subjectName}). ` +
      `Your teacher has not enabled any topics for ${scope.chapterTitle ?? 'this subject'} yet, so I can't help with this question here. ` +
      `Please pick an enabled chapter or ask your teacher which topics to study.`
    return {
      answer_case: 'out_of_scope',
      label: 'Outside study scope',
      summary: '',
      approaches: [],
      answer_md: md,
      citations: [],
      concept: null,
      diagram: null,
      needs_followup: null,
      retrieval_used: false,
      semantic_used: false
    }
  }

  // ---- Deterministic maths solver (ANY subject) ------------------------------
  // Supported exact forms (linear, quadratic with rational roots, 2x2 systems,
  // pure arithmetic) are solved EXACTLY — no model tokens, no hallucinated
  // arithmetic. This runs BEFORE the subject gate on purpose: a maths equation
  // typed into a Science chat used to reach the model, which answered with
  // contradictory steps (steps said x = 7 while the summary said x = 4). The
  // solver refuses prose, so Science word problems (units, formulas, RAG)
  // still take the model path unchanged.
  const math = trySolveMath(req.question)
  if (math) return buildMathResult(math, scope)

  const { passages, semantic } = await retrievePassages({
    query: req.question,
    subjectId: scope.subjectId,
    schoolId: scope.schoolId,
    chapterId: scope.chapterId,
    excludeTopicIds: scope.excludedTopicIds,
    matchCount: 6
  })

  // Another deterministic guard: no passages, no enabled topics for this
  // chapter → refuse rather than letting the model wander.
  const chapterHasTopics = scope.allowedTopics.length > 0
  if (passages.length === 0 && !chapterHasTopics) {
    const md =
      `I couldn't find approved material or enabled topics for this in your study scope (${scope.boardName} Class ${scope.grade}, ${scope.subjectName}). ` +
      `I can only help with topics your school has enabled. Please choose an enabled topic or chapter, or ask your teacher.`
    return {
      answer_case: 'out_of_scope',
      label: 'Outside study scope',
      summary: '',
      approaches: [],
      answer_md: md,
      citations: [],
      concept: null,
      diagram: null,
      needs_followup: null,
      retrieval_used: false,
      semantic_used: false
    }
  }

  // Curriculum-relevance guardrail: nothing retrieved AND no lexical trace of
  // the enabled curriculum in the question → refuse without burning model time.
  if (passages.length === 0 && !questionTouchesCurriculum(req.question, scope)) {
    const suggestions = scope.allowedTopics.slice(0, 3).map((t) => `• ${t.title}`).join('\n')
    const scopeLine = `${scope.boardName} · Class ${scope.grade} · ${scope.subjectName}`
    return {
      answer_case: 'out_of_scope',
      label: 'Outside your study scope',
      summary: '',
      approaches: [],
      answer_md:
        `That does not look like a question from your study scope (${scopeLine}). ` +
        `This tutor answers only from your enabled ${scope.subjectName} topics so your study stays focused and grounded in approved material.` +
        (suggestions ? `\n\n**You can ask me about:**\n${suggestions}` : '') +
        `\n\nIf this really is part of your syllabus, ask your teacher to enable the topic or rephrase it around your enabled topics.`,
      citations: [],
      concept: null,
      diagram: null,
      needs_followup: null,
      retrieval_used: false,
      semantic_used: false
    }
  }

  // Progressive delivery: tier decides whether approach 1 is generated alone
  // (client fetches approaches 2..4 in the background) or all four at once.
  // Brief (1-mark) answers stay single-call — they are short anyway and the
  // length contract does not want four approaches for them.
  const detail = estimateDetailTier(req.question)
  const singleApproach = opts?.progressive === true && detail.tier !== 'brief'
  const { chapterTitles } = await loadCitationContext(scope)
  const system = buildSystemPrompt(scope, { singleApproach })
  const user = buildUserPrompt(req, passages, scope, chapterTitles)
  // Serverless deadline: the platform (Vercel) hard-kills this function at its
  // maxDuration, and a killed function returns a non-JSON error page which the
  // student sees as a cryptic "network problem". Fail EARLY with a clear,
  // actionable message instead — leaving a safety margin for the DB writes.
  const remainingMs = opts?.deadlineAt ? opts.deadlineAt - Date.now() : null
  if (remainingMs !== null && remainingMs < 15_000) {
    throw new OllamaError(
      'The tutor ran out of time for this question. Please press Send and try again — answers are much faster once the model is warm, and shorter questions help.',
      'timeout'
    )
  }
  const timeoutMs = remainingMs !== null ? Math.max(10_000, Math.min(remainingMs - 3_000, 285_000)) : undefined

  let parsed: Record<string, unknown>
  try {
    // Temperature 0.2 (shared setting in scripts/tutor-prompt.json): factual,
    // board-level answers with a strict JSON contract reward low temperature;
    // diversity across the four approaches comes from the contract, not heat.
    // Output length follows the student's wording/marks cue (detail tier);
    // single-approach first pass caps lower — one complete approach, not four.
    parsed = await chatJson(system, user, {
      temperature: TUTOR_GENERATION.temperature,
      timeoutMs,
      numPredict: Math.min(TUTOR_GENERATION.num_predict, singleApproach ? 1200 : TIER_NUM_PREDICT[detail.tier])
    })
  } catch (err) {
    if (err instanceof OllamaError) throw err
    throw err
  }

  let answerCase = String(parsed.answer_case ?? 'out_of_scope') as AnswerCase
  if (!['covered', 'application', 'out_of_scope', 'unclear'].includes(answerCase)) answerCase = 'out_of_scope'
  const summary = String(parsed.summary ?? '').trim().slice(0, 300)
  const approaches = coerceApproaches(parsed.approaches).slice(0, singleApproach ? 1 : 6)
  let concept = parsed.concept ? String(parsed.concept).slice(0, 200) : null
  let needsFollowup = parsed.needs_followup ? String(parsed.needs_followup).slice(0, 300) : null
  const rawCitations = Array.isArray(parsed.citations) ? parsed.citations.map(String) : []
  const diagram = parsed.diagram ? parseDiagram(parsed.diagram) : null

  // Back-compat: if the model ignored the approaches contract but wrote an
  // answer_md, wrap it as a single explanation approach instead of failing.
  const legacyMd = typeof parsed.answer_md === 'string' ? parsed.answer_md.trim() : ''
  if (approaches.length === 0 && legacyMd) {
    approaches.push({
      label: 'Tutor answer',
      kind: 'explanation',
      steps: legacyMd.split('\n').filter((l) => l.trim()).slice(0, 16),
      answer: summary
    })
  }

  // --- Guardrails applied in code, not just in the prompt ---------------------
  const passageIndex = new Map(passages.map((p, i) => [`S${i + 1}`, p]))

  // Strip [S#] markers inside steps that don't correspond to a real passage.
  const cleanApproaches = (list: StoredApproach[]): StoredApproach[] =>
    list.map((a) => ({ ...a, steps: a.steps.map((s) => stripInvalidCitationMarkers(s, passageIndex)) }))

  if (answerCase === 'covered') {
    const valid = rawCitations.filter((c) => passageIndex.has(c))
    if (valid.length === 0) {
      // Claimed coverage without a real citation → downgrade honestly.
      answerCase = 'application'
      if (!concept) concept = scope.allowedTopics[0]?.title ?? scope.subjectName
    }
    const citations = buildCitations(valid, passageIndex as Map<string, RetrievedPassage>, scope, chapterTitles)
    const finalApproaches = cleanApproaches(approaches)
    // Self-contradiction guard: the model sometimes writes approaches whose
    // final answers disagree (or contradict the summary). We cannot regenerate
    // here — surface it honestly instead of presenting conflicting results.
    if (!approachesConsistent([summary, ...finalApproaches.map((a) => a.answer)])) {
      needsFollowup = needsFollowup
        ? `${needsFollowup} Note: the approaches above gave different final results — trust the worked steps and re-check this one with your teacher.`
        : 'Heads up: the approaches above gave different final results — trust the worked steps and re-check this one with your teacher.'
    }
    const finalSummary =
      answerCase === 'application'
        ? summary || (concept ? `${concept} — application practice` : '')
        : summary
    const md =
      (answerCase === 'application'
        ? '*(No approved passage covered this, so this is practice material building on an enabled topic — not a book/PYQ reference.)*\n\n'
        : '') + renderApproachesMarkdown(finalSummary, finalApproaches, citations.map(citationLabel))
    return {
      answer_case: answerCase === 'application' ? 'application' : 'covered',
      label: answerCase === 'application' ? 'Explanation from enabled topics' : 'Answered from your material',
      summary: finalSummary,
      approaches: finalApproaches,
      answer_md: md,
      citations,
      concept,
      diagram,
      needs_followup: needsFollowup,
      retrieval_used: passages.length > 0,
      semantic_used: semantic,
      more_pending: singleApproach && finalApproaches.length > 0
    }
  }

  if (answerCase === 'application') {
    if (!concept) concept = scope.allowedTopics[0]?.title ?? scope.subjectName
    const finalApproaches = cleanApproaches(approaches)
    if (!approachesConsistent([summary, ...finalApproaches.map((a) => a.answer)])) {
      needsFollowup = needsFollowup
        ? `${needsFollowup} Note: the approaches above gave different final results — trust the worked steps and re-check this one with your teacher.`
        : 'Heads up: the approaches above gave different final results — trust the worked steps and re-check this one with your teacher.'
    }
    return {
      answer_case: 'application',
      label: 'Application / Extension',
      summary: summary || (concept ? `${concept} — application practice` : ''),
      approaches: finalApproaches,
      answer_md: renderApproachesMarkdown(summary, finalApproaches, []),
      citations: [],
      concept,
      diagram,
      needs_followup: needsFollowup,
      retrieval_used: passages.length > 0,
      semantic_used: semantic,
      more_pending: singleApproach && finalApproaches.length > 0
    }
  }

  if (answerCase === 'unclear') {
    if (!needsFollowup) needsFollowup = 'Could you rephrase or add the missing details?'
    return {
      answer_case: 'unclear',
      label: 'Need a bit more information',
      summary: '',
      approaches: [],
      answer_md: legacyMd || needsFollowup,
      citations: [],
      concept: null,
      diagram: null,
      needs_followup: needsFollowup,
      retrieval_used: passages.length > 0,
      semantic_used: semantic
    }
  }

  // out_of_scope — append helpful suggestions from enabled topics.
  const suggestions = scope.allowedTopics.slice(0, 3).map((t) => `• ${t.title}`).join('\n')
  const scopeLine = `${scope.boardName} · Class ${scope.grade} · ${scope.subjectName}`
  return {
    answer_case: 'out_of_scope',
    label: 'Outside your study scope',
    summary: '',
    approaches: [],
    answer_md:
      (legacyMd ||
        `That question is outside the scope I'm allowed to help with (${scopeLine}). I'm limited to your school's enabled topics so that your study stays focused and grounded in approved material.`) +
      (suggestions ? `\n\n**You can ask me about:**\n${suggestions}` : ''),
    citations: [],
    concept: null,
    diagram: null,
    needs_followup: null,
    retrieval_used: passages.length > 0,
    semantic_used: semantic
  }
}

function stripInvalidCitationMarkers(md: string, passageIndex: Map<string, unknown>): string {
  // Remove [S#] markers that don't correspond to a real retrieved passage so we
  // never show a fake citation.
  return md.replace(/\[(S\d+)\]/g, (match, id: string) => (passageIndex.has(id) ? match : ''))
}

function buildCitations(
  ids: string[],
  passageIndex: Map<string, RetrievedPassage>,
  scope: TutorScope,
  chapterTitles: Map<string, string>
): Citation[] {
  const seen = new Set<string>()
  const out: Citation[] = []
  for (const id of ids) {
    if (seen.has(id)) continue
    seen.add(id)
    const p = passageIndex.get(id)
    if (!p) continue
    out.push({
      id,
      source_type: p.source_type,
      source_title: p.source_title,
      chapter: p.chapter_id ? chapterTitles.get(p.chapter_id) ?? null : null,
      page_number: p.page_number,
      document_id: p.document_id,
      exam_year: p.exam_year,
      question_no: p.question_no,
      board: scope.boardName,
      class_grade: scope.grade,
      subject: scope.subjectName,
      school_name: null,
      approval: 'approved',
      similarity: p.similarity
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// Progressive delivery — approaches 2..4 generated in the background
//
// Phase 1 (answerQuestion with progressive: true) returns the single best
// approach fast; the client renders it immediately and then calls
// POST /api/tutor/more-approaches, which runs THIS function while the student
// reads. The merged answer is written back to the chat message AND to the
// answer store, so the next student asking the same question gets the complete
// multi-approach answer from the store instantly.
// ---------------------------------------------------------------------------

const MORE_APPROACH_BUDGET = 1900

function buildMoreApproachesPrompt(first: StoredApproach): string {
  return [
    'CONTINUATION TASK — PROVIDE THREE MORE APPROACHES:',
    'You already gave this ONE approach to the student (do NOT repeat or reword it):',
    `  label: ${first.label}`,
    `  kind: ${first.kind}`,
    `  steps: ${JSON.stringify(first.steps)}`,
    `  answer: ${first.answer}`,
    'Now return the SAME JSON object shape with "approaches" holding EXACTLY THREE MORE genuinely distinct, COMPLETE approaches to the SAME question.',
    'They must end with the same final result as the approach above, cite only the passages provided ([S#]), use readable Unicode maths, and add genuinely new routes (independent derivation, alternative explanation, exact verification, honest analogy) — never the same explanation reworded.'
  ].join('\n')
}

export async function answerMoreApproaches(
  req: TutorRequest,
  first: StoredApproach,
  opts?: { deadlineAt?: number }
): Promise<{ approaches: StoredApproach[]; retrieval_used: boolean; semantic_used: boolean }> {
  const scope = req.scope
  const key = `${scope.subjectId}::${questionKey(scope.subjectId, req.question)}`
  return singleFlight(moreFlights, key, async () => {
    const { passages, semantic } = await retrievePassages({
      query: req.question,
      subjectId: scope.subjectId,
      schoolId: scope.schoolId,
      chapterId: scope.chapterId,
      excludeTopicIds: scope.excludedTopicIds,
      matchCount: 6
    })
    if (passages.length === 0) return { approaches: [], retrieval_used: false, semantic_used: semantic }

    const { chapterTitles } = await loadCitationContext(scope)
    // Full four-approach contract (quality rules) + the continuation task.
    const system = buildSystemPrompt(scope)
    const user = buildUserPrompt(req, passages, scope, chapterTitles, buildMoreApproachesPrompt(first))
    const remainingMs = opts?.deadlineAt ? opts.deadlineAt - Date.now() : null
    if (remainingMs !== null && remainingMs < 15_000) {
      throw new OllamaError(
        'The extra approaches ran out of time. Your first approach is already saved — press Send on any follow-up and the rest will catch up.',
        'timeout'
      )
    }
    const timeoutMs = remainingMs !== null ? Math.max(10_000, Math.min(remainingMs - 3_000, 285_000)) : undefined
    const detail = estimateDetailTier(req.question)
    const parsed = await chatJson(system, user, {
      temperature: TUTOR_GENERATION.temperature,
      timeoutMs,
      numPredict: Math.min(TUTOR_GENERATION.num_predict, MORE_APPROACH_BUDGET, TIER_NUM_PREDICT[detail.tier])
    })

    const answerCase = String(parsed.answer_case ?? '')
    if (!['covered', 'application'].includes(answerCase)) {
      return { approaches: [], retrieval_used: passages.length > 0, semantic_used: semantic }
    }
    const more = coerceApproaches(parsed.approaches).slice(0, 3)
    const passageIndex = new Map(passages.map((p, i) => [`S${i + 1}`, p]))
    const cleaned = more
      .filter((a) => a.label.toLowerCase().trim() !== first.label.toLowerCase().trim())
      .map((a) => ({ ...a, steps: a.steps.map((st) => stripInvalidCitationMarkers(st, passageIndex)) }))
    return { approaches: cleaned, retrieval_used: passages.length > 0, semantic_used: semantic }
  })
}
