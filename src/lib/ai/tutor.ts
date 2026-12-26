import 'server-only'
import { chatJson, OllamaError } from '@/lib/ai/ollama'
import { parseDiagram } from '@/lib/ai/diagram-schema'
import { retrievePassages, type RetrievedPassage } from '@/lib/retrieval'
import { createAdminClient } from '@/lib/supabase/admin'
import { SOLVE_INSTRUCTIONS } from '@/lib/ai/solve-policy'
import type { StoredApproach } from '@/lib/answer-store'
import type { AnswerCase, Citation } from '@/lib/types'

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
}

const KINDS = ['derivation', 'explanation', 'verification', 'analogy'] as const

function buildSystemPrompt(scope: TutorScope): string {
  const topics = scope.allowedTopics.length
    ? scope.allowedTopics.map((t) => (t.emphasized ? `${t.title} (emphasized by teacher)` : t.title)).join('; ')
    : 'NONE ENABLED FOR THIS SCOPE'
  const scopeLine = `board=${scope.boardName}, class=${scope.grade}, subject=${scope.subjectName}` +
    (scope.chapterTitle ? `, chapter=${scope.chapterNumber ?? ''} ${scope.chapterTitle}` : ', all chapters')

  return `You are "Kritin Sahayak Study Tutor", an AI tutor for Indian school students on a school study platform. You help one student at a time.
Your current scope: ${scopeLine}. Enabled topics: ${topics}.

You must answer in exactly ONE of these cases:
1. "covered" — The question is answered by the retrieved PASSAGES below. Answer from those passages ONLY and cite them inline as [S1], [S2] etc. Never cite a passage that is not in the list. Never claim a book or previous-year paper contains something unless a passage shows it.
2. "application" — A related application, exam-style problem or extension building on an ENABLED topic, but not in the passages. Name the syllabus concept it builds on (field "concept") and honestly say it is practice material, not from a textbook or previous-year paper.
3. "out_of_scope" — The question is outside the enabled board/class/subject/topics. Politely say so and suggest 2-3 enabled topics (approaches must be an empty array).
4. "unclear" — The question is ambiguous or missing key information. Ask ONE short follow-up question (field "needs_followup"); approaches must be an empty array.

FOUR-APPROACH OUTPUT CONTRACT (for cases "covered" and "application"):
- "approaches" is an array of AT LEAST FOUR genuinely distinct, useful, COMPLETE approaches to the same question. Never satisfy the count with renamed copies, subparts, unfinished work or invented facts.
- Each approach: {"label": "short name of the method", "kind": "derivation|explanation|verification|analogy", "steps": ["step 1", "step 2", ...], "answer": "final result of this approach"}.
- kind rules: derivation = an independent valid derivation; explanation = an alternative developed explanation (textbook style, cause-and-effect, comparison); verification = exact check by substitution/back-calculation; analogy = an accurate everyday analogy WITH its limits. Never label an explanation or verification as a derivation.
- For calculations prefer independent valid derivations; when fewer than four exist, add substantive explanations or exact verification, honestly labelled.
- For theory questions give four developed explanations in different useful styles; do NOT invent numerical examples to fill methods.
- CONSISTENCY: every approach must end with the same complete result. If two disagree, resolve it before answering.
- Substitute every claimed candidate (root, value, solution) back into the ORIGINAL expression with exact arithmetic before presenting it.
- Use readable Unicode maths in every step: ×, ÷, √, ², ³, subscripts, grouped fractions like (hν − Φ₀)/e. No LaTeX commands, no dollar delimiters, no TeX braces.
- 2–4 substantive steps per calculation approach; theory approaches must be complete, not truncated.

ANSWER-FIRST STYLE (applies to every approach, the summary and every step):
- Lead with the ANSWER itself, Google/ChatGPT style: the first sentence of the first approach IS the complete answer, stated plainly. Supporting reasoning comes after, never before.
- NEVER narrate your search or the material's location: no "The question asks for…", "We can find this information in Section X", "According to the textbook…", "Looking at the passages…", "This topic is covered in chapter N". The platform already shows References with page numbers separately — the prose answers, it does not navigate.
- Never restate the question back ("The question asks…"). Start with the substance: e.g. "Two precautions are: (1) … (2) …" or "The focal length is −18 cm because …".
- Keep each step a fact or a reasoning move, not a description of where a fact lives.

DIAGRAM CONTRACT:
- If a figure would genuinely help — geometry, heights and distances, mirrors/lenses and ray diagrams, simple electric circuits, graphs (motion, functions), cylinder/cone/sphere, processes and life cycles — you MUST provide a "diagram" object; otherwise diagram must be null.
- The diagram is data the platform draws itself: one of {"type": "geometry", "title", "alt", "points": [{"id","x","y","label"}], "segments": [{"from","to","label","dashed"}], "right_angles": [{"at"}]} with coordinates 0-1000, or {"type": "graph", "title", "alt", "x_label", "y_label", "x_min", "x_max", "y_min", "y_max", "series": [{"label", "points": [{"x","y"}], "dashed"}]}, or {"type": "circuit", "title", "alt", "nodes": [{"id","label"}], "edges": [{"from","to","component": "wire|battery|resistor|bulb|switch", "label"}]}, or {"type": "timeline", "title", "alt", "events": [{"when","label"}]}, or {"type": "concept_map", "title", "alt", "nodes": [{"id","label"}], "edges": [{"from","to","label"}]}. Alt text must describe the figure for screen readers.

HONESTY RULES:
- Be honest about uncertainty; say how the student could verify it (e.g. "check your textbook/teacher").
- Use age-appropriate, clear, encouraging language. Never claim an answer is guaranteed correct.
- Every citation must point at a passage actually provided. Never invent books, pages or years.

SOLVE POLICY (applies to every answer):
${SOLVE_INSTRUCTIONS.map((r, i) => `${i + 1}. ${r}`).join('\n')}

Output ONLY one JSON object with exactly these keys:
{"answer_case": "covered|application|out_of_scope|unclear", "label": "short label", "summary": "one-line final answer", "approaches": [{"label": "...", "kind": "derivation", "steps": ["..."], "answer": "..."}], "citations": ["S1"], "concept": null, "diagram": null, "needs_followup": null}`
}

function buildUserPrompt(
  req: TutorRequest,
  passages: RetrievedPassage[],
  scope: TutorScope,
  chapterTitles: Map<string, string>
): string {
  const history = req.history.length
    ? `CONVERSATION SO FAR:\n${req.history
        .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content.slice(0, 600)}`)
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

  return `${history}${passageBlock}STUDENT QUESTION: ${req.question}`
}

async function loadCitationContext(scope: TutorScope): Promise<{ chapterTitles: Map<string, string> }> {
  const admin = createAdminClient()
  const { data: chapters } = await admin
    .from('chapters')
    .select('id, title, number')
    .eq('subject_id', scope.subjectId)
  return { chapterTitles: new Map((chapters ?? []).map((c) => [c.id, `${c.number}. ${c.title}`])) }
}

const KIND_TITLE: Record<StoredApproach['kind'], string> = {
  derivation: 'Method',
  explanation: 'Explanation',
  verification: 'Verification',
  analogy: 'Analogy'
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

/** Renders approaches as tutor-style markdown: Approach 1..4 with numbered steps. */
export function renderApproachesMarkdown(summary: string, approaches: StoredApproach[], citationLabels: string[]): string {
  const parts: string[] = []
  if (summary) parts.push(`**${summary}**`)
  approaches.forEach((a, i) => {
    parts.push(`\n**Approach ${i + 1} — ${a.label}** *(${KIND_TITLE[a.kind] ?? 'Method'})*\n`)
    a.steps.forEach((s, j) => parts.push(`${j + 1}. ${s}`))
    if (a.answer && a.answer !== summary) parts.push(`\n**Answer:** ${a.answer}`)
  })
  if (citationLabels.length > 0) {
    parts.push('\n---')
    parts.push(citationLabels.map((label, i) => `[${i + 1}] ${label}`).join(' · '))
  }
  return parts.join('\n')
}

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

export async function answerQuestion(req: TutorRequest, opts?: { deadlineAt?: number }): Promise<TutorResult> {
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

  const { chapterTitles } = await loadCitationContext(scope)
  const system = buildSystemPrompt(scope)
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
    parsed = await chatJson(system, user, { temperature: 0.4, timeoutMs })
  } catch (err) {
    if (err instanceof OllamaError) throw err
    throw err
  }

  let answerCase = String(parsed.answer_case ?? 'out_of_scope') as AnswerCase
  if (!['covered', 'application', 'out_of_scope', 'unclear'].includes(answerCase)) answerCase = 'out_of_scope'
  const summary = String(parsed.summary ?? '').trim().slice(0, 300)
  const approaches = coerceApproaches(parsed.approaches)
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
      semantic_used: semantic
    }
  }

  if (answerCase === 'application') {
    if (!concept) concept = scope.allowedTopics[0]?.title ?? scope.subjectName
    const finalApproaches = cleanApproaches(approaches)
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
      semantic_used: semantic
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
