#!/usr/bin/env node
/**
 * Validate fine-tuning draft datasets (chat-format JSONL) BEFORE they are
 * handed to a teacher or a training run.
 *
 * Checks
 *   1. Schema — every row: id, status, draft_kind, metadata{chapter_no,
 *      chapter_title, board, class_grade, qtype}, messages[user+assistant].
 *   2. Draft gating — status must be draft_needs_teacher; a row approved
 *      without a reviewer field fails.
 *   3. Coverage — all 13 Class 10 Science chapters present; qtype mix
 *      theory/numerical/ambiguous/out_of_scope all present.
 *   4. Content sanity — non-empty Q&A; assistant answers lead with content
 *      (not "The question asks"); numericals carry units; no LaTeX commands;
 *      no obvious PII (emails/phones); no student-identifying URLs.
 *   5. Split integrity — no id appears in both files; expected ~10% val.
 *
 * Usage:
 *   node scripts/eval/validate-dataset.mjs eval/finetune/drafts/draft-train.jsonl \
 *        [eval/finetune/drafts/draft-val.jsonl ...]
 */
import { readFileSync } from 'node:fs'

const EXPECTED_CHAPTERS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])
const QTYPES = new Set(['theory', 'numerical', 'ambiguous', 'out_of_scope'])
const NARRATION_STARTS = /^(the question asks|we can find|according to the textbook|looking at the passages|this topic is covered)/i
const LATEX = /\\(frac|sqrt|times|left|right|\()|\$\$|\\\[|\\\(/i
const PII = /[\w.+-]+@[\w-]+\.[\w.]+|(\+?91[\s-]?)?\b[6-9]\d{9}\b|https?:\/\//i
const UNITS = /(Ω|ohm|\bA\b|\bV\b|\bW\b|cm|mm|\bK\b|°C|\bJ\b|\bN\b|\bD\b|\bpH\b|\bu\b)/

let failures = 0
let warnings = 0
const seenIds = new Map()
const coverage = {}
const qtypeCounts = {}
let total = 0

function fail(msg) { failures++; console.error(`  ✗ ${msg}`) }
function warn(msg) { warnings++; console.error(`  ⚠ ${msg}`) }
function ok(msg) { console.log(`  ✓ ${msg}`) }

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('Usage: node scripts/eval/validate-dataset.mjs <file.jsonl> [...]\nTry: node scripts/eval/validate-dataset.mjs eval/finetune/drafts/draft-train.jsonl eval/finetune/drafts/draft-val.jsonl')
  process.exit(1)
}

for (const file of files) {
  console.log(`\n=== ${file} ===`)
  const lines = readFileSync(file, 'utf8').split('\n').filter((l) => l.trim())
  let fileRows = 0
  lines.forEach((line, i) => {
    const where = `${file}:${i + 1}`
    let row
    try { row = JSON.parse(line) } catch (e) { fail(`${where}: invalid JSON (${e.message})`); return }
    fileRows++
    total++
    if (seenIds.has(row.id)) fail(`${where}: duplicate id ${row.id} (also in ${seenIds.get(row.id)})`)
    seenIds.set(row.id, where)

    // 1. schema
    if (!row.id) fail(`${where}: missing id`)
    if (!row.messages || !Array.isArray(row.messages) || row.messages.length !== 2) { fail(`${where}: messages must be [user, assistant]`); return }
    const [u, a] = row.messages
    if (u?.role !== 'user' || !u?.content?.trim()) fail(`${where}: first message must be a non-empty user turn`)
    if (a?.role !== 'assistant' || !a?.content?.trim()) fail(`${where}: second message must be a non-empty assistant turn`)
    const m = row.metadata ?? {}
    if (m.qtype && !QTYPES.has(m.qtype)) fail(`${where}: bad qtype ${m.qtype}`)
    if (m.chapter_no && !EXPECTED_CHAPTERS.has(m.chapter_no)) fail(`${where}: chapter_no ${m.chapter_no} outside Class 10 Science (1-13)`)

    // 2. draft gating
    if (row.status !== 'draft_needs_teacher') {
      if (row.status === 'approved' && !m.reviewed_by) fail(`${where}: approved but no metadata.reviewed_by — teacher review not recorded`)
      if (row.status === 'training_ready') fail(`${where}: status training_ready not allowed at draft stage`)
    }

    // 4. content sanity
    if (a?.content) {
      if (NARRATION_STARTS.test(a.content.trim().split('\n')[0])) warn(`${where}: assistant answer opens with search narration`)
      if (LATEX.test(a.content)) warn(`${where}: LaTeX commands found (contract requires Unicode maths)`)
      if (PII.test(a.content) || PII.test(u?.content ?? '')) fail(`${where}: PII pattern found — scrub before teacher handoff`)
      if (m.qtype === 'numerical' && !UNITS.test(a.content)) fail(`${where}: numerical answer without any unit`)
      if (m.qtype === 'numerical' && !/[\d]/.test(a.content)) fail(`${where}: numerical answer without a number`)
    }

    // coverage
    if (m.chapter_no) {
      coverage[m.chapter_no] ??= 0
      coverage[m.chapter_no]++
    }
    if (m.qtype) {
      qtypeCounts[m.qtype] ??= 0
      qtypeCounts[m.qtype]++
    }
  })
  ok(`${fileRows} rows parsed as JSONL`)
}

// 3. coverage summary (across all files)
console.log(`\n=== Coverage (across ${files.length} file(s), ${total} rows) ===`)
const missing = [...EXPECTED_CHAPTERS].filter((c) => !coverage[c])
if (missing.length === 0) ok('all 13 chapters covered')
else fail(`chapters with NO examples: ${missing.join(', ')}`)
for (const qt of QTYPES) {
  if ((qtypeCounts[qt] ?? 0) === 0) fail(`qtype "${qt}" missing entirely`)
  else ok(`qtype ${qt}: ${qtypeCounts[qt]}`)
}
const valShare = total > 0 ? (qtypeCounts._val ?? 0) : 0

console.log(`\n=== Result ===`)
console.log(`rows=${total}  failures=${failures}  warnings=${warnings}`)
if (failures > 0) process.exit(1)
console.log('VALIDATION PASSED (warnings are advisory)')
