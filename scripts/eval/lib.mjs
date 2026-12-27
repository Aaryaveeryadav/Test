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
import tutorPrompt from '../tutor-prompt.json' with { type: 'json' }

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
export const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
export const OLLAMA = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '')
const BASIC_AUTH = process.env.OLLAMA_BASIC_AUTH || '' // "user:password" — only when the tunnel enforces basic auth
export const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text'
export const DEFAULT_CHAT_MODEL = process.env.OLLAMA_CHAT_MODEL || 'llama3.1:8b'
// Shared generation + retrieval settings — scripts/tutor-prompt.json is the
// single source of truth (mirrored by src/lib/ai/tutor.ts). PARITY RULE: the
// eval prompt below renders the SAME contract blocks as the app.
export const TUTOR_PROMPT_VERSION = tutorPrompt.version
export const TEMPERATURE = tutorPrompt.generation.temperature
export const NUM_CTX = tutorPrompt.generation.num_ctx
export const NUM_PREDICT = tutorPrompt.generation.num_predict
export const RRF_K = tutorPrompt.retrieval.rrf_k
export const MATCH_COUNT = tutorPrompt.retrieval.match_count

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
  // NOTE: the boards table has NO `code` column (id, name, status only) — the
  // earlier `boards!inner(id, name, code)` here made EVERY scope lookup fail
  // with "column boards_2.code does not exist".
  const base = admin
    .from('subjects')
    .select('id, name, code, classes!inner(id, grade, boards!inner(id, name))')
    .eq('status', 'active')
  let q = base
  if (entry.board) q = q.eq('classes.boards.name', entry.board)
  if (entry.class_grade) q = q.eq('classes.grade', entry.class_grade)
  if (entry.subject) q = q.ilike('name', entry.subject)
  let { data, error } = await q.limit(1)
  let boardMatched = Boolean(entry.board)
  // Board-name fallback: golden entries may name a board the DB seeds under a
  // different label. Subject + grade is what retrieval actually needs; report
  // the mismatch instead of failing the whole entry.
  if (!error && !data?.[0] && entry.board) {
    let q2 = base
    if (entry.class_grade) q2 = q2.eq('classes.grade', entry.class_grade)
    if (entry.subject) q2 = q2.ilike('name', entry.subject)
    const res2 = await q2.limit(1)
    data = res2.data
    error = res2.error
    boardMatched = false
  }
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
  // Does this subject have ANY active chapters? Subjects without chapters
  // (e.g. Mathematics before its textbook is ingested) cannot run retrieval
  // — the caller skips them honestly instead of burning model time.
  const { count: chapterCount } = await admin
    .from('chapters')
    .select('id', { count: 'exact', head: true })
    .eq('subject_id', subject.id)
    .eq('status', 'active')
  return {
    subjectId: subject.id,
    subjectName: subject.name,
    boardName: subject.classes?.boards?.name ?? entry.board ?? '',
    grade: subject.classes?.grade ?? entry.class_grade ?? null,
    chapterId,
    hasChapters: (chapterCount ?? 0) > 0,
    boardMatched
  }
}

// --- Prompt mirror (renders the SAME shared contract as src/lib/ai/tutor.ts) --

export function buildEvalSystemPrompt(scope) {
  const policy = JSON.parse(readFileSync(new URL('../solve-policy.json', import.meta.url), 'utf8'))
  const topics = scope.allowedTopics?.length
    ? scope.allowedTopics.map((t) => t.title).join('; ')
    : 'ALL TOPICS OF THE CHAPTER (evaluation context)'
  const scopeLine = `board=${scope.boardName}, class=${scope.grade}, subject=${scope.subjectName}` +
    (scope.chapterTitle ? `, chapter=${scope.chapterTitle}` : ', all chapters')
  const p = tutorPrompt.prompt
  const sections = tutorPrompt._render_order ?? [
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
  const blocks = sections.map((key) => p[key]?.join('\n')).filter(Boolean)
  return [
    p.identity_template.replace('{scope_line}', scopeLine).replace('{topics}', topics),
    '',
    'You must answer in exactly ONE of these cases:',
    p.answer_case_rules.join('\n'),
    '',
    ...blocks.flatMap((b) => [b, '']),
    `SOLVE POLICY (applies to every answer):`,
    policy.instructions.map((r, i) => `${i + 1}. ${r}`).join('\n'),
    '',
    p.output_schema
  ].join('\n')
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

/** One tutor request, JSON mode, same options as production (num_predict too). */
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
        // Keep the model resident across sequential eval entries — a mid-run
        // unload would add the full 40-70 s cold load to the NEXT entry.
        keep_alive: '30m',
        options: { temperature: TEMPERATURE, num_ctx: NUM_CTX, num_predict: NUM_PREDICT }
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

/**
 * Light word-form folding (plural / -ed / -ing) so the scorer tolerates
 * "glows"/"glow", "scattered"/"scatter", "classes"/"class". Deliberately NOT
 * a real stemmer — only safe, unambiguous suffixes, never prefixes.
 */
export function stemW(w) {
  if (w.length <= 4) return w
  if (w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.endsWith('ied')) return w.slice(0, -3) + 'y'
  if (/(?:s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2)
  let r = w
  for (const suf of ['ing', 'ed', 'es', 's']) {
    if (r.endsWith(suf) && r.length - suf.length >= 3) {
      r = r.slice(0, -suf.length)
      if (/(.)\1$/.test(r) && !/[aeiou]$/.test(r)) r = r.slice(0, -1) // running → runn → run
      break
    }
  }
  return r
}

/** A point is covered when ANY of its alternative phrasings matches. */
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export function pointCovered(variants, answerText) {
  const hay = norm(answerText)
  const hayWords = new Set(norm(answerText).split(' '))
  const hayStems = new Set([...hayWords].map(stemW))
  for (const variant of variants ?? []) {
    const v = norm(variant)
    if (!v) continue
    // Word-boundary match, NOT raw substring: the normed haystack is a token
    // stream (JSON keys collapse into it), so '2 a' previously matched inside
    // '2 answer' — a false positive caught by the formatting tests.
    if (new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(v)}(?![\\p{L}\\p{N}])`, 'u').test(hay)) return true
    const words = contentWords(variant)
    if (words.length === 0) continue
    let hit = words.filter((w) => hayWords.has(w)).length / words.length
    if (hit < 0.8) {
      // word-form tolerance: same comparison on stemmed forms ("scattered" ↔ "scatter")
      hit = words.filter((w) => hayStems.has(stemW(w))).length / words.length
    }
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
  const answersRaw = approaches.map((a) => String(a?.answer ?? '')).filter((s) => s.trim())
  if (answersRaw.length >= 2 && answersRaw.slice(1).some((x) => !answersAgree(answersRaw[0], x))) {
    problems.push('approach answers disagree (consistency)')
  }
  return { ok: problems.length === 0, problems }
}

/**
 * FINAL numeric value of an answer (fractions + decimals kept intact — norm()
 * destroys them) plus the unit token right after it, if any.
 */
function numericProfile(s) {
  const t = String(s ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}./ ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const ms = [...t.matchAll(/(\d+\/\d+|\d+(?:\.\d+)?)/g)]
  if (ms.length === 0) return null
  const last = ms[ms.length - 1]
  const tok = last[1]
  const value = tok.includes('/') ? Number(tok.split('/')[0]) / Number(tok.split('/')[1]) : Number(tok)
  const after = t.slice(last.index + tok.length, last.index + tok.length + 6)
  const u = /^ ([a-z]{1,4})(?: |$)/.exec(after)
  return { value, unit: u ? u[1] : null }
}

/** "a" ≡ "amp" ≡ "ampere" (prefix); "a" vs "v" is a contradiction. */
function unitsCompatible(x, y) {
  if (!x || !y) return true
  return x.startsWith(y) || y.startsWith(x)
}

/**
 * Two approach final answers agree when they are phrasings of the SAME
 * result: containment ("2 A" ⊂ "I = 2 A"), ≥80% stemmed word overlap, or
 * numerically equal values with no unit contradiction ("3/4" ≡ "0.75").
 * Exact-string equality was wrong: the contract demands the same RESULT,
 * not byte-identical wording — that false positive flagged g01/g03.
 */
export function answersAgree(a, b) {
  const x = norm(a)
  const y = norm(b)
  if (!x || !y) return false
  if (x === y || x.includes(y) || y.includes(x)) return true
  const wx = contentWords(a).map(stemW)
  const wy = new Set(contentWords(b).map(stemW))
  if (wx.length > 0 && wx.filter((w) => wy.has(w)).length / wx.length >= 0.8) return true
  // numeric comparison on the RAW strings (norm destroys fractions/decimals)
  const px = numericProfile(a)
  const py = numericProfile(b)
  if (px && py && Math.abs(px.value - py.value) <= 1e-9 && unitsCompatible(px.unit, py.unit)) return true
  return false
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
export function retrievalHit(entry, passages, chapterTitles = null) {
  const exp = entry.retrieval ?? {}
  const checks = []
  let firstHitRank = null
  passages.forEach((p, i) => {
    const rank = i + 1
    let hit = false
    if (exp.expect_page?.length && p.page_number != null && exp.expect_page.includes(p.page_number)) hit = true
    if (exp.expect_chapter_title && norm(exp.expect_chapter_title)) {
      const expT = norm(exp.expect_chapter_title)
      // Match the passage's ACTUAL chapter (resolved from chapter_id) when we
      // can — source_title is the DOCUMENT title and does not always carry the
      // chapter name, which made identical specs hit or MISS by chunk luck
      // (the g08 artifact). Fall back to source_title only when unknown.
      const chapterTitle = p.chapter_id ? chapterTitles?.get(p.chapter_id) ?? null : null
      if (chapterTitle && norm(chapterTitle).includes(expT)) hit = true
      else if (!chapterTitle && norm(p.source_title).includes(expT)) hit = true
    }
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
