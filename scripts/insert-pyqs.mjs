#!/usr/bin/env node
/**
 * Insert extracted PYQ rows into the `pyqs` table and index them for RAG,
 * replicating exactly what the app's master-actions 'pyqs' action does
 * (insert → syncPyqChunk: delete old chunks for the pyq, embed content with
 * the local Ollama model (best-effort — a null embedding still leaves the
 * chunk searchable by keyword), insert a chunk row with status 'approved').
 *
 * Staged review decisions applied here (set 31-1-1, authorized 2026-12-23):
 *  - Q7, Q12, Q21, Q32  → status 'archived' (figure-dependent: printed diagrams
 *    were never in the indexed text; archived rows are excluded from every
 *    student-facing query, which filters status='active')
 *  - Q35                → status 'active' (only its optional (b)(ii) needs the
 *    flower diagram; alternative (a) is complete text)
 *  - Q17–Q20            → the paper's own printed Assertion/Reason code legend
 *    is prepended verbatim so the questions are self-contained
 *
 * Runs on YOUR machine against .env.local (the app env), because embeddings
 * need your local Ollama and the service-role key never leaves your box.
 *
 * Usage:
 *   node --env-file=.env.local scripts/insert-pyqs.mjs ingest/pyqs/out-31-1-1.json [--dry-run] [--replace]
 *
 *   --dry-run  show what would be inserted, write nothing
 *   --replace  delete existing rows for the same subject+year+exam (and their
 *              chunks) first — use to re-run after fixing data or to backfill
 *              embeddings once Ollama is reachable
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const OLLAMA = process.env.OLLAMA_BASE_URL
const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text'
const BASIC_AUTH = process.env.OLLAMA_BASIC_AUTH

const [inputPath, ...flags] = process.argv.slice(2)
if (!inputPath) {
  console.error('Usage: node --env-file=.env.local scripts/insert-pyqs.mjs <extracted.json> [--dry-run] [--replace]')
  process.exit(1)
}
const dryRun = flags.includes('--dry-run')
const replace = flags.includes('--replace')

if (!URL_ || !KEY) {
  if (dryRun) console.warn('(no Supabase env — dry-run only)\n')
  else {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/insert-pyqs.mjs ...')
    process.exit(1)
  }
}

const paper = JSON.parse(readFileSync(inputPath, 'utf8'))
const map = JSON.parse(readFileSync(new URL('../ingest/pyqs/chapter-map.json', import.meta.url), 'utf8'))

// ---- Staged review decisions ----
// Archive rule is PER-QUESTION, not per-set: rows auto-flagged 'figure' by the
// extractor (ingest/pyqs/flag-patterns.json) are figure-dependent or garbled
// at the source and are excluded from student flows (every student-facing
// query filters status='active'). All other rows go in as active.
const ARCHIVE_FLAG = 'figure'
const AR_LEGEND = `For Questions number 17 to 20, two statements are given — one labelled as Assertion (A) and the other labelled as Reason (R). Select the correct answer to these questions from the codes (A), (B), (C) and (D) as given below.
(A) Both Assertion (A) and Reason (R) are true and Reason (R) is the correct explanation of Assertion (A).
(B) Both Assertion (A) and Reason (R) are true, but Reason (R) is not the correct explanation of Assertion (A).
(C) Assertion (A) is true, but Reason (R) is false.
(D) Assertion (A) is false, but Reason (R) is true.`
const LEGEND_FOR = new Set(['Q17', 'Q18', 'Q19', 'Q20'])

const rows = paper.rows.map((r) => {
  const questionText = LEGEND_FOR.has(r.question_no) ? `${AR_LEGEND}\n\n${r.question_text}` : r.question_text
  return {
    subject_id: map.subject_id,
    year: r.year,
    exam: r.exam,
    question_no: r.question_no,
    question_text: questionText,
    marks: r.marks,
    answer_text: null, // question papers have no printed answers
    chapter_id: r.chapter_number ? map.chapter_ids[String(r.chapter_number)] : null,
    status: r.flag === ARCHIVE_FLAG ? 'archived' : 'active'
  }
})

console.log(`Paper : ${paper.stats.paper}`)
const archivedNos = rows.filter((r) => r.status === 'archived').map((r) => r.question_no)
console.log(`Rows  : ${rows.length} (${rows.length - archivedNos.length} active, ${archivedNos.length} archived: ${archivedNos.join(', ') || '—'})`)
console.log(`Marks : ${rows.reduce((s, r) => s + (r.marks ?? 0), 0)}`)
if (dryRun) {
  for (const r of rows) {
    console.log(`  ${r.question_no} [${r.status}] ch=${r.chapter_id ?? 'null'} ${r.question_text.slice(0, 60).replace(/\n/g, ' ')}...`)
  }
  console.log('DRY RUN — nothing written.')
  process.exit(0)
}

const admin = createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } })

// Idempotency guard: refuse to double-insert unless --replace
const exam = rows[0].exam
const { data: existing, count: existingCount } = await admin
  .from('pyqs')
  .select('id', { count: 'exact' })
  .eq('subject_id', map.subject_id)
  .eq('year', rows[0].year)
  .eq('exam', exam)
if ((existingCount ?? 0) > 0 && !replace) {
  console.error(`\n${existingCount} rows already exist for ${exam} (${rows[0].year}). Re-run with --replace to delete and re-insert them.`)
  process.exit(1)
}
if ((existingCount ?? 0) > 0 && replace) {
  const ids = (existing ?? []).map((r) => r.id)
  const { error: eDelChunks } = await admin.from('chunks').delete().in('pyq_id', ids)
  if (eDelChunks) throw eDelChunks
  const { error: eDel } = await admin.from('pyqs').delete().in('id', ids)
  if (eDel) throw eDel
  console.log(`Replaced ${ids.length} existing rows for ${exam}.`)
}

const { data: inserted, error } = await admin.from('pyqs').insert(rows).select('id, question_no, status')
if (error) throw error
console.log(`Inserted ${inserted.length} pyqs rows.`)

// ---- RAG sync (replica of syncPyqChunk; only active rows are indexed) ----
async function embedBatch(texts) {
  if (!OLLAMA) throw new Error('OLLAMA_BASE_URL not set — embeddings will be skipped.')
  const headers = { 'Content-Type': 'application/json' }
  if (BASIC_AUTH) headers.Authorization = `Basic ${Buffer.from(BASIC_AUTH).toString('base64')}`
  const res = await fetch(`${OLLAMA}/api/embed`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model: EMBED_MODEL, input: texts, keep_alive: '30m' }),
    signal: AbortSignal.timeout(20_000)
  })
  if (!res.ok) throw new Error(`Embedding failed (HTTP ${res.status})`)
  const json = await res.json()
  if (!Array.isArray(json.embeddings) || json.embeddings.length !== texts.length) {
    throw new Error('Embedding model returned an unexpected response.')
  }
  return json.embeddings
}

const active = inserted.filter((r) => r.status === 'active')
const original = new Map(paper.rows.map((r) => [r.question_no, r]))
let indexed = 0
let unembedded = 0
const BATCH = 8
for (let i = 0; i < active.length; i += BATCH) {
  const slice = active.slice(i, i + BATCH)
  let vectors = slice.map(() => null)
  try {
    vectors = await embedBatch(slice.map((r) => {
      const o = original.get(r.question_no)
      return (LEGEND_FOR.has(r.question_no) ? `${AR_LEGEND}\n\n${o.question_text}` : o.question_text)
    }))
  } catch (err) {
    console.warn(`Embedding unavailable (${err.message}); chunks stored without vectors — keyword search still works. Re-run with --replace once Ollama is reachable to backfill.`)
  }
  const chunkRows = slice.map((r, j) => {
    const o = original.get(r.question_no)
    const content = LEGEND_FOR.has(r.question_no) ? `${AR_LEGEND}\n\n${o.question_text}` : o.question_text
    if (vectors[j]) indexed++
    else unembedded++
    return {
      school_id: null,
      subject_id: map.subject_id,
      chapter_id: o.chapter_number ? map.chapter_ids[String(o.chapter_number)] : null,
      source_type: 'pyq',
      source_title: `PYQ · ${exam} ${o.year}`,
      exam_year: o.year,
      question_no: r.question_no,
      pyq_id: r.id,
      content,
      embedding: vectors[j],
      status: 'approved'
    }
  })
  const { error: chunkErr } = await admin.from('chunks').insert(chunkRows)
  if (chunkErr) throw chunkErr
}

console.log(`\nDone. ${inserted.length} rows in pyqs (${archivedNos.length} archived, excluded from student flows).`)
console.log(`RAG: ${indexed} chunks embedded, ${unembedded} stored without vectors (keyword-searchable).`)
