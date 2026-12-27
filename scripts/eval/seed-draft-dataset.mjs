#!/usr/bin/env node
/**
 * Seed DRAFT fine-tuning examples from the approved curriculum DB.
 *
 * PURPOSE: scale the curated seed drafts (eval/finetune/drafts/*.jsonl) beyond
 * the hand-written set by pairing active PYQ questions with the best-matching
 * APPROVED TEXTBOOK/TEACHER-NOTES chunk of the same chapter.
 *
 * HARD RULES (same as scripts/eval/build-finetune-dataset.mjs):
 *   1. Every emitted row is status "draft_needs_teacher" — NEVER trainable
 *      until a teacher reviews/edits the row (answer quality is only as good
 *      as the lexical pairing; the teacher is the quality gate).
 *   2. Only chunks with status 'approved' AND source_type IN
 *      ('textbook','teacher_notes') are used as answer candidates. PYQ chunks
 *      are EXCLUDED — they contain the question text, not an answer (this was
 *      a real failure mode caught in review).
 *   3. Assertion/Reason boilerplate questions and instruction-sheet chunks are
 *      excluded by pattern; questions shorter than 15 chars are excluded.
 *   4. PII scrub (emails/phones/urls/long digit runs) on every emitted text.
 *   5. Deterministic ~10% holdout split by sha256(id) — never train on val.
 *   6. A coverage manifest (13 chapters × qtype) is written so the teacher can
 *      see exactly where examples are missing.
 *
 * Usage (machine with Supabase access):
 *   node --env-file=.env.local scripts/eval/seed-draft-dataset.mjs \
 *        [--per-chapter 12] [--out eval/finetune/drafts/db-seed] [--dry-run]
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { requireEnv, flag } from './lib.mjs'

const PER_CHAPTER = Number(flag('per-chapter', 12))
const outDir = flag('out', 'eval/finetune/drafts/db-seed')
const dryRun = process.argv.includes('--dry-run')

const admin = requireEnv()

const SCRUB = { emails: 0, phones: 0, urls: 0, digits: 0 }
function scrub(text) {
  let s = String(text ?? '')
  s = s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, () => { SCRUB.emails++; return '[email removed]' })
  s = s.replace(/(\+?91[\s-]?)?\b[6-9]\d{9}\b/g, () => { SCRUB.phones++; return '[phone removed]' })
  s = s.replace(/https?:\/\/\S+/g, () => { SCRUB.urls++; return '[link removed]' })
  s = s.replace(/\b\d{8,}\b/g, (m) => { SCRUB.digits++; return '[number removed]' })
  return s
}

// A question is "numerical" when it asks for a value: digits + units/formula cues.
function classify(q) {
  const s = q.toLowerCase()
  if (/\b(calculate|find|how much|how many|determine the (current|resistance|power|value|focal)|what (current|resistance|power))\b/.test(s) || (/[\d]\s*(Ω|ohm|v\b|volt|amp|a\b|w\b|watt|cm|m\b|km|°c|k\b)/.test(s) && /[\d]/.test(s))) return 'numerical'
  if (/^(explain the process|why does this happen|what is this)\b/.test(s.trim())) return 'ambiguous'
  return 'theory'
}

// Pair each active PYQ with the best approved textbook/notes chunk OF ITS
// CHAPTER by full-text rank (ts_rank on the chunks' content_tsv).
const sql = `
WITH pairs AS (
  SELECT p.id, p.question_text, p.marks, p.year, p.exam,
         c.number AS ch_no, c.title AS ch_title,
         k.content, k.source_type, k.source_title, k.page_number, k.id AS chunk_id,
         ts_rank(k.content_tsv,
                 plainto_tsquery('english', left(regexp_replace(p.question_text, '[^a-zA-Z0-9 ]+', ' ', 'g'), 200))) AS rank,
         row_number() OVER (PARTITION BY c.number ORDER BY
           ts_rank(k.content_tsv, plainto_tsquery('english', left(regexp_replace(p.question_text, '[^a-zA-Z0-9 ]+', ' ', 'g'), 200))) DESC NULLS LAST,
           p.question_no, p.id) AS rn
  FROM pyqs p
  JOIN chapters c ON c.id = p.chapter_id
  JOIN LATERAL (
    SELECT ch.id, ch.content, ch.source_type, ch.source_title, ch.page_number, ch.content_tsv
    FROM chunks ch
    WHERE ch.chapter_id = p.chapter_id
      AND ch.status = 'approved'
      AND ch.source_type IN ('textbook', 'teacher_notes')
    ORDER BY ts_rank(ch.content_tsv,
                     plainto_tsquery('english', left(regexp_replace(p.question_text, '[^a-zA-Z0-9 ]+', ' ', 'g'), 200))) DESC NULLS LAST
    LIMIT 1
  ) k ON true
  WHERE p.status = 'active'
    AND length(trim(p.question_text)) > 15
    AND p.question_text NOT LIKE '%Assertion (A)%'
    AND p.question_text NOT LIKE '%For Questions number%'
)
SELECT id, ch_no, ch_title, question_text, marks, year, exam, content,
       source_type, source_title, page_number, chunk_id
FROM pairs WHERE rn <= $1 AND content IS NOT NULL
ORDER BY ch_no, rn`

// Supabase JS cannot parameterise arbitrary SQL; interpolate a validated int.
const perChapter = Math.max(1, Math.min(50, Math.floor(PER_CHAPTER)))
const { data, error } = await admin.rpc('exec_sql', { query: sql.replace('$1', String(perChapter)) }).single()
  .catch(() => ({ data: null, error: { message: 'exec_sql RPC not present' } }))

let rows = data?.rows ?? data ?? null
if (!rows) {
  console.error(
    'The exec_sql helper RPC is not available. Run the pairing query below in\n' +
    'the Supabase SQL editor (or add the helper), then write the CSV/JSON to\n' +
    `${outDir}/pairs.json and re-run with --from-pairs.\n\n${sql.replace('$1', String(perChapter))}`
  )
  process.exit(2)
}

const out = []
for (const r of rows) {
  const q = scrub(r.question_text).trim()
  const a = scrub(r.content).trim()
  if (!q || !a) continue
  const id = `db_${r.id.slice(0, 8)}_${r.ch_no}`
  const meta = {
    chapter_no: r.ch_no,
    chapter_title: r.ch_title,
    subject: 'Science',
    class_grade: 10,
    board: 'CBSE',
    qtype: classify(q),
    source: `${r.source_type}:${r.source_title}${r.page_number != null ? ` p.${r.page_number}` : ''} (chunk ${r.chunk_id})`,
    origin_pyq: `${r.exam} ${r.year ?? ''} · ${r.marks ?? '?'} marks`.trim(),
    pairing: `lexical (ts_rank) — answer candidate, TEACHER MUST VERIFY it actually answers the question`,
    created: new Date().toISOString().slice(0, 10),
    target_style: 'answer-first, board-level, Unicode maths, units on every quantity'
  }
  out.push({
    id,
    status: 'draft_needs_teacher',
    draft_kind: 'db_pairing_seed',
    metadata: meta,
    messages: [
      { role: 'user', content: q },
      { role: 'assistant', content: a }
    ]
  })
}

const hashSplit = (id) => (createHash('sha256').update(String(id)).digest()[0] % 10 === 0 ? 'val' : 'train')
const train = out.filter((r) => hashSplit(r.id) === 'train')
const val = out.filter((r) => hashSplit(r.id) === 'val')

const byChapter = {}
for (const r of out) {
  const c = r.metadata.chapter_no
  byChapter[c] ??= { theory: 0, numerical: 0, ambiguous: 0, out_of_scope: 0, total: 0 }
  byChapter[c][r.metadata.qtype]++
  byChapter[c].total++
}
const manifest = {
  generated_at: new Date().toISOString(),
  rows: out.length,
  train: train.length,
  val_holdout: val.length,
  pii_scrub: SCRUB,
  chapter_coverage: byChapter,
  missing_chapters: Object.keys(byChapter).length < 13
    ? Object.keys(byChapter).length === 0 ? [1,2,3,4,5,6,7,8,9,10,11,12,13] : undefined,
  gating: 'ALL rows draft_needs_teacher — teacher review is the quality gate; nothing here is training data until reviewed'
}

if (dryRun) {
  console.log(JSON.stringify(manifest, null, 2))
  process.exit(0)
}
mkdirSync(dirname(`${outDir}/train.jsonl`), { recursive: true })
writeFileSync(`${outDir}/train.jsonl`, train.map((r) => JSON.stringify(r)).join('\n') + '\n')
writeFileSync(`${outDir}/val.jsonl`, val.map((r) => JSON.stringify(r)).join('\n') + '\n')
writeFileSync(`${outDir}/manifest.json`, JSON.stringify(manifest, null, 2))
console.log(`Wrote ${outDir}/train.jsonl (${train.length}) + ${outDir}/val.jsonl (${val.length}); all draft_needs_teacher`)
console.log(JSON.stringify(manifest, null, 2))
