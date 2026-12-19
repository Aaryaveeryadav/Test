#!/usr/bin/env node
/**
 * Shared library for the tutor evaluation scripts (scripts/eval/*).
 *
 * Runs on the machine that can reach BOTH:
 *  - Ollama          (OLLAMA_BASE_URL)   — embeddings + chat
 *  - Supabase        (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
 *
 * It deliberately mirrors the production pipeline in src/lib/retrieval.ts and
 * src/lib/ai/tutor.ts (hybrid retrieval + RRF, JSON-mode chat, temperature 0.4,
 * num_ctx 8192). PARITY RULE: if you change the production prompt or retrieval
 * settings, update the mirrors here in the same change — or run this script
 * against the app itself — so evaluation always measures what ships.
 * No secrets are read from or written to any committed file.
 */
import { createClient } from '@supabase/supabase-js'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
export const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
export const OLLAMA = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '')
const BASIC_AUTH = process.env.OLLAMA_BASIC_AUTH || '' // "user:password" — only when the tunnel enforces basic auth
export const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text'
export const DEFAULT_CHAT_MODEL = process.env.OLLAMA_CHAT_MODEL || 'llama3.1:8b'
export const TEMPERATURE = 0.4
export const NUM_CTX = 8192 // keep identical to src/lib/ai/ollama.ts unless truncation is proven
export const RRF_K = 60
export const MATCH_COUNT = 6

export function requireEnv() {
  const missing = []
  if (!SUPABASE_URL) missing.push('NEXT_PUBLIC_SUPABASE_URL')
  if (!SERVICE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY')
  if (missing.length) {
    console.error(`Missing env vars: ${missing.join(', ')}\nRun with: node --env-file=.env.local scripts/eval/<script>.mjs`)
    process.exit(1)
  }
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })
}

export function flag(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`)
  return i === -1 ? fallback : (process.argv[i + 1] ?? fallback)
}
export function hasFlag(name) {
  return process.argv.includes(`--${name}`)
}

/** Headers for Ollama calls — mirrors src/lib/ai/ollama.ts (basic auth when configured). */
export function ollamaHeaders(extra = {}) {
  const headers = { 'content-type': 'application/json', ...extra }
  if (BASIC_AUTH) headers['authorization'] = `Basic ${Buffer.from(BASIC_AUTH, 'utf8').toString('base64')}`
  return headers
}

export async function embed(text, timeoutMs = 20000) {
  const res = await fetch(`${OLLAMA}/api/embed`, {
    method: 'POST',
    headers: ollamaHeaders(),
    body: JSON.stringify({ model: EMBED_MODEL, input: text }),
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) throw new Error(`Embedding failed (HTTP ${res.status})`)
  const json = await res.json()
  if (!Array.isArray(json.embeddings) || json.embeddings.length !== 1) {
    throw new Error('Embedding model returned an unexpected response')
  }
  return json.embeddings[0]
}

/** Mirror of retrievePassages(): hybrid pgvector + FTS fused with RRF. */
export async function retrieve(admin, { query, subjectId, chapterId = null, matchCount = MATCH_COUNT }) {
  const byId = new Map()
  let semantic = false
  let ftsRows = []
  try {
    const vector = await embed(query)
    const { data, error } = await admin.rpc('match_chunks', {
      p_query_embedding: vector,
      p_subject: subjectId,
      p_school: null, // evaluation runs against master (shared) material only
      p_chapter: chapterId,
      p_exclude_topics: [],
      p_match_count: matchCount
    })
    if (!error && Array.isArray(data)) {
      semantic = true
      for (const row of data) byId.set(row.id, row)
    }
  } catch {
    // embeddings unavailable — keyword path still evaluated
  }
  const { data: fts } = await admin.rpc('fts_chunks', {
    p_query: query,
    p_subject: subjectId,
    p_school: null,
    p_chapter: chapterId,
    p_exclude_topics: [],
    p_match_count: matchCount
  })
  if (Array.isArray(fts)) {
    ftsRows = fts
    for (const row of fts) if (!byId.has(row.id)) byId.set(row.id, row)
  }
  const scores = new Map()
  const addRanks = (rows) => rows.forEach((row, i) => scores.set(row.id, (scores.get(row.id) ?? 0) + 1 / (RRF_K + i + 1)))
  addRanks([...byId.values()].filter((r) => r.similarity !== null).slice(0, matchCount))
  addRanks(ftsRows)
  const fused = [...byId.values()]
    .map((row) => ({ row, score: scores.get(row.id) ?? 0 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, matchCount)
  return { passages: fused.map(({ row }, i) => ({ ...row, rank: i + 1 })), semantic }
}

// --- Golden set ---------------------------------------------------------------

export function loadGoldenSet(path) {
  return readFileSync(path, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l, i) => {
      const obj = JSON.parse(l)
      obj.__line = i + 1
      if (!obj.id) throw new Error(`Golden line ${i + 1}: missing id`)
      if (!obj.question) throw new Error(`Golden line ${i + 1} (${obj.id}): missing question`)
      if (!Array.isArray(obj.expected_points)) obj.expected_points = []
      obj.competitive_only = Boolean(obj.competitive_only)
      obj.retrieval = obj.retrieval ?? {}
      return obj
    })
}

/** Resolve board+class+subject (+ optional chapter title) to IDs from the DB. */
export async function resolveScope(admin, entry) {
  let q = admin.from('subjects').select('id, name, code, classes!inner(id, grade, boards!inner(id, name, code))').eq('status', 'active')
  if (entry.board) q = q.eq('classes.boards.name', entry.board)
  if (entry.class_grade) q = q.eq('classes.grade', entry.class_grade)
  if (entry.subject) q = q.ilike('name', entry.subject)
  const { data, error } = await q.limit(1)
  if (error) throw new Error(`Scope lookup failed for ${entry.id}: ${error.message}`)
  const subject = data?.[0]
  if (!subject) return null
  let chapterId = null
  if (entry.chapter_title) {
    const { data: chapters } = await admin
      .from('chapters')
      .select('id, number, title')
      .eq('subject_id', subject.id)
      .ilike('title', `%${entry.chapter_title}%`)
      .eq('status', 'active')
      .limit(1)
    chapterId = chapters?.[0]?.id ?? null
  }
  return {
    subjectId: subject.id,
    subjectName: subject.name,
    boardName: subject.classes?.boards?.name ?? entry.board ?? '',
    grade: subject.classes?.grade ?? entry.class_grade ?? null,
    chapterId
  }
}

// --- Prompt mirror (parity with src/lib/ai/tutor.ts) --------------------------

export function buildEvalSystemPrompt(scope) {
  const policy = JSON.parse(readFileSync(new URL('../solve-policy.json', import.meta.url), 'utf8'))
  const topics = scope.allowedTopics?.length
    ? scope.allowedTopics.map((t) => t.title).join('; ')
    : 'ALL TOPICS OF THE CHAPTER (evaluation context)'
  const scopeLine = `board=${scope.boardName}, class=${scope.grade}, subject=${scope.subjectName}` +
    (scope.chapterTitle ? `, chapter=${scope.chapterTitle}` : ', all chapters')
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

COMPETITIVE LABELING: if a method is useful mainly for competitive exams (JEE/NEET/Olympiad) rather than the board syllabus, prefix its label with "[Competitive]" and keep at least two board-level methods that fully answer the question without it.

HONESTY RULES:
- Be honest about uncertainty; say how the student could verify it (e.g. "check your textbook/teacher").
- Use age-appropriate, clear, encouraging language. Never claim an answer is guaranteed correct.
- Every citation must point at a passage actually provided. Never invent books, pages or years.

SOLVE POLICY (applies to every answer):
${policy.instructions.map((r, i) => `${i + 1}. ${r}`).join('\n')}

Output ONLY one JSON object with exactly these keys:
{"answer_case": "covered|application|out_of_scope|unclear", "label": "short label", "summary": "one-line final answer", "approaches": [{"label": "...", "kind": "derivation", "steps": ["..."], "answer": "..."}], "citations": ["S1"], "concept": null, "diagram": null, "needs_followup": null}`
}

const SOURCE_LABELS = { textbook: 'Textbook', syllabus: 'Syllabus', teacher_notes: 'Teacher notes', pyq: 'Previous-year question', practice_question: 'Practice question' }

export function buildEvalUserPrompt(passages, question) {
  const passageBlock = passages.length
    ? `RETRIEVED PASSAGES from approved material (cite as [S#]):\n` +
      passages
        .map((p, i) => {
          const meta = `[S${i + 1}] source: ${SOURCE_LABELS[p.source_type] ?? p.source_type} — "${p.source_title}"` +
            (p.page_number != null ? `, page ${p.page_number}` : '') +
            (p.exam_year != null ? `, year ${p.exam_year}` : '') +
            (p.question_no ? `, question ${p.question_no}` : '') +
            `, approved`
          return `${meta}\n${String(p.content).slice(0, 900)}`
        })
        .join('\n---\n') +
      `\n\n`
    : `RETRIEVED PASSAGES: none. Do NOT cite anything and do NOT claim any book or paper covers this.\n\n`
  return `${passageBlock}STUDENT QUESTION: ${question}`
}

/** One tutor request, JSON mode, same options as production. */
export async function chatJson(model, system, user, timeoutMs = 120000) {
  const started = Date.now()
  try {
    const res = await fetch(`${OLLAMA}/api/chat`, {
      method: 'POST',
      headers: ollamaHeaders(),
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ],
        stream: false,
        format: 'json',
        options: { temperature: TEMPERATURE, num_ctx: NUM_CTX }
      }),
      signal: AbortSignal.timeout(timeoutMs)
    })
    const latencyMs = Date.now() - started
    if (!res.ok) return { ok: false, latencyMs, error: `HTTP ${res.status}` }
    const json = await res.json()
    const content = json?.message?.content ?? ''
    let parsed = null
    let parseError = null
    try {
      parsed = JSON.parse(content)
    } catch {
      const start = content.indexOf('{')
      const end = content.lastIndexOf('}')
      if (start >= 0 && end > start) {
        try { parsed = JSON.parse(content.slice(start, end + 1)) } catch (e2) { parseError = e2?.message }
      } else parseError = 'no JSON object found'
    }
    return { ok: true, latencyMs, parsed, raw: content, parseError }
  } catch (err) {
    return { ok: false, latencyMs: Date.now() - started, error: err?.message ?? String(err) }
  }
}

/** VRAM/size residency of loaded models (Ollama /api/ps — same as `ollama ps`). */
export async function modelStats() {
  try {
    const res = await fetch(`${OLLAMA}/api/ps`, { headers: ollamaHeaders(), signal: AbortSignal.timeout(5000) })
    if (!res.ok) return null
    const json = await res.json()
    return (json.models ?? []).map((m) => ({
      name: m.name,
      size_bytes: m.size,
      size_vram_bytes: m.size_vram ?? null,
      digest: (m.digest ?? '').slice(0, 12)
    }))
  } catch {
    return null
  }
}

// --- Deterministic metrics -----------------------------------------------------

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[\u200b-\u200d\uFEFF]/g, '')
    .replace(/[^ \p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

function contentWords(s) {
  const STOP = new Set(['the', 'a', 'an', 'of', 'in', 'to', 'and', 'is', 'are', 'that', 'this', 'it', 'on', 'for', 'with', 'as', 'at', 'by', 'be', 'or', 'from', 'when', 'which'])
  return norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w))
}

/** A point is covered when ANY of its alternative phrasings matches. */
export function pointCovered(variants, answerText) {
  const hay = norm(answerText)
  const hayWords = new Set(norm(answerText).split(' '))
  for (const variant of variants ?? []) {
    const v = norm(variant)
    if (!v) continue
    if (hay.includes(v)) return true
    const words = contentWords(variant)
    if (words.length === 0) continue
    const hit = words.filter((w) => hayWords.has(w)).length / words.length
    if (hit >= 0.8) return true
  }
  return false
}

/** Percentage of expected points covered by the answer text. */
export function coverage(entry, answerText) {
  const points = entry.expected_points ?? []
  if (points.length === 0) return null // nothing approved to compare — not scored
  const per = points.map((variants) => pointCovered(variants, answerText))
  return { score: per.filter(Boolean).length / points.length, per_point: per }
}

const KINDS = new Set(['derivation', 'explanation', 'verification', 'analogy'])

/** Format compliance with the four-approach output contract. */
export function formatCheck(parsed) {
  if (!parsed || typeof parsed !== 'object') return { ok: false, problems: ['not a JSON object'] }
  const problems = []
  const answerCase = String(parsed.answer_case ?? '')
  if (!['covered', 'application', 'out_of_scope', 'unclear'].includes(answerCase)) problems.push(`bad answer_case: ${answerCase}`)
  const approaches = Array.isArray(parsed.approaches) ? parsed.approaches : []
  if (answerCase === 'covered' || answerCase === 'application') {
    if (approaches.length < 4) problems.push(`only ${approaches.length} approaches (need ≥4)`)
  }
  for (const a of approaches) {
    if (!a || typeof a !== 'object') { problems.push('non-object approach'); continue }
    if (!KINDS.has(String(a.kind))) problems.push(`bad kind: ${a.kind}`)
    if (!Array.isArray(a.steps) || a.steps.filter((s) => String(s).trim()).length === 0) problems.push(`approach "${a.label}" has no steps`)
    if (!String(a.answer ?? '').trim()) problems.push(`approach "${a.label}" has no answer`)
    if (/\\frac|\\sqrt|\\times|\\\(|\\\)|\$\$|\$[^$]+\$/.test(JSON.stringify(a))) problems.push(`approach "${a.label}" contains LaTeX commands`)
  }
  const answers = approaches.map((a) => norm(a?.answer)).filter(Boolean)
  if (answers.length >= 2 && new Set(answers).size > 1) problems.push('approach answers disagree (consistency)')
  return { ok: problems.length === 0, problems }
}

/** Citation validity: cited ids must exist among provided passages. */
export function citationCheck(parsed, passages) {
  const provided = new Set(passages.map((_, i) => `S${i + 1}`))
  const raw = Array.isArray(parsed?.citations) ? parsed.citations.map(String) : []
  const valid = raw.filter((c) => provided.has(c))
  const invalid = raw.filter((c) => !provided.has(c))
  const inline = []
  const text = JSON.stringify(parsed?.approaches ?? [])
  for (const m of text.matchAll(/\[(S\d+)\]/g)) inline.push(m[1])
  return {
    cites: raw.length,
    valid: valid.length,
    invalid: invalid.length,
    invalid_ids: [...new Set(invalid)],
    inline_invalid: [...new Set(inline.filter((c) => !provided.has(c)))]
  }
}

/** Competitive-only labelling check (four-approaches-v2 contract). */
export function competitiveCheck(parsed, entry) {
  const approaches = Array.isArray(parsed?.approaches) ? parsed.approaches : []
  const labels = approaches.map((a) => String(a?.label ?? ''))
  const marked = labels.filter((l) => l.toUpperCase().startsWith('[COMPETITIVE]')).length
  const boardMethods = labels.filter((l) => !l.toUpperCase().startsWith('[COMPETITIVE]')).length
  if (!entry.competitive_only) return { applicable: false, marked, boardMethods }
  return { applicable: true, marked, boardMethods, ok: marked >= 1 && boardMethods >= 2 }
}

/** Retrieval hit metrics against the golden entry's retrieval expectations. */
export function retrievalHit(entry, passages) {
  const exp = entry.retrieval ?? {}
  const checks = []
  let firstHitRank = null
  passages.forEach((p, i) => {
    const rank = i + 1
    let hit = false
    if (exp.expect_page?.length && p.page_number != null && exp.expect_page.includes(p.page_number)) hit = true
    if (exp.expect_chapter_title && norm(exp.expect_chapter_title) && norm(p.source_title).includes(norm(exp.expect_chapter_title))) hit = true
    if (exp.expect_source_title && norm(p.source_title).includes(norm(exp.expect_source_title))) hit = true
    if (exp.must_contain_any?.length) {
      const hay = norm(p.content)
      if (exp.must_contain_any.some((phrase) => norm(phrase) && hay.includes(norm(phrase)))) hit = true
    }
    if (hit && firstHitRank === null) firstHitRank = rank
    if (hit) checks.push(rank)
  })
  return { hit: firstHitRank !== null, first_hit_rank: firstHitRank, hit_ranks: checks }
}

export function percentile(values, p) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]
}

export function hashSplit(id, buckets = 10, holdoutBucket = 0) {
  const h = createHash('sha256').update(String(id)).digest()
  return h[0] % buckets === holdoutBucket ? 'val' : 'train'
}
