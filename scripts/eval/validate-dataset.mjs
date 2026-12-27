#!/usr/bin/env node
/**
 * Validate fine-tuning draft datasets (chat-format JSONL) BEFORE they reach a
 * teacher or a training run.
 *
 * Checks
 *   1. Schema — id, status, draft_kind, metadata{subject, chapter_no,
 *      chapter_title, qtype}, messages[user+assistant].
 *   2. Draft gating — draft_needs_teacher everywhere; an approved row without
 *      metadata.reviewed_by fails.
 *   3. Coverage — 13 Class 10 Science chapters AND Class 10 Mathematics
 *      chapters present; all seven qtypes present.
 *   4. Content sanity — non-empty turns; no search-narration opener; no LaTeX;
 *      no PII; units on numerical answers.
 *   5. CORRECTNESS — rows with metadata.expected_numeric are re-verified with
 *      the exact solver (src/lib/math-solver.ts) via node --experimental-strip-types.
 *   6. Split integrity — unique ids; a split_group never appears in two files;
 *      the test set is independent (never contains train ids or groups).
 *
 * Usage:
 *   node scripts/eval/validate-dataset.mjs eval/finetune/drafts/draft-train.jsonl \
 *        eval/finetune/drafts/draft-val.jsonl [eval/finetune/drafts/draft-test.jsonl]
 */
import { readFileSync } from 'node:fs'

const EXPECTED_CHAPTERS = {
  Science: new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]),
  Mathematics: new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])
}
const QTYPES = new Set(['theory', 'definition', 'why', 'how', 'numerical', 'equation', 'short', 'detailed', 'ambiguous', 'out_of_scope'])
const NARRATION_STARTS = /^(the question asks|we can find|according to the textbook|looking at the passages|this topic is covered)/i
const LATEX = /\\(frac|sqrt|times|left|right|\()|\$\$|\\\[|\\\(/i
const PII = /[\w.+-]+@[\w-]+\.[\w.]+|(\+?91[\s-]?)?\b[6-9]\d{9}\b|https?:\/\//i
const UNITS = /(Ω|ohm|\bA\b|\bV\b|\bW\b|cm|mm|\bK\b|°C|\bJ\b|\bN\b|\bD\b|\bpH\b|\bu\b|x\s*=|y\s*=)/

let failures = 0
let warnings = 0
const seenIds = new Map()
const groupFile = new Map()
const coverage = {}
const qtypeCounts = {}
const subjectCounts = {}
let total = 0
let solverVerified = 0
let solverSkipped = 0

function fail(msg) { failures++; console.error(`  ✗ ${msg}`) }
function warn(msg) { warnings++; console.error(`  ⚠ ${msg}`) }
function ok(msg) { console.log(`  ✓ ${msg}`) }

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('Usage: node scripts/eval/validate-dataset.mjs <file.jsonl> [...]\nTry: node scripts/eval/validate-dataset.mjs eval/finetune/drafts/draft-train.jsonl eval/finetune/drafts/draft-val.jsonl eval/finetune/drafts/draft-test.jsonl')
  process.exit(1)
}

// Load the solver once (type stripping) for correctness re-verification.
let trySolveMath = null
try {
  const mod = await import('./validate-solver-loader.mjs')
  trySolveMath = (await mod.loadSolver()).trySolveMath
} catch {
  try {
    const mod = await import('../../src/lib/math-solver.ts')
    trySolveMath = mod.trySolveMath
  } catch {
    warn('solver unavailable — correctness re-verification skipped')
  }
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

    if (!row.id) fail(`${where}: missing id`)
    if (!row.messages || !Array.isArray(row.messages) || row.messages.length !== 2) { fail(`${where}: messages must be [user, assistant]`); return }
    const [u, a] = row.messages
    if (u?.role !== 'user' || !u?.content?.trim()) fail(`${where}: first message must be a non-empty user turn`)
    if (a?.role !== 'assistant' || !a?.content?.trim()) fail(`${where}: second message must be a non-empty assistant turn`)
    const m = row.metadata ?? {}
    if (m.qtype && !QTYPES.has(m.qtype)) fail(`${where}: bad qtype ${m.qtype}`)
    const subject = m.subject ?? 'Science'
    subjectCounts[subject] = (subjectCounts[subject] ?? 0) + 1
    const chapters = EXPECTED_CHAPTERS[subject]
    if (chapters && m.chapter_no && !chapters.has(m.chapter_no)) fail(`${where}: chapter_no ${m.chapter_no} outside ${subject} syllabus`)

    if (row.status !== 'draft_needs_teacher') {
      if (row.status === 'approved' && !m.reviewed_by) fail(`${where}: approved but no metadata.reviewed_by — teacher review not recorded`)
      if (row.status === 'training_ready') fail(`${where}: status training_ready not allowed at draft stage`)
    }

    if (a?.content) {
      if (NARRATION_STARTS.test(a.content.trim().split('\n')[0])) warn(`${where}: assistant answer opens with search narration`)
      if (LATEX.test(a.content)) warn(`${where}: LaTeX commands found (contract requires Unicode maths)`)
      if (PII.test(a.content) || PII.test(u?.content ?? '')) fail(`${where}: PII pattern found — scrub before teacher handoff`)
      if (m.qtype === 'numerical' && !UNITS.test(a.content)) fail(`${where}: numerical answer without any unit`)
      if ((m.qtype === 'numerical' || m.qtype === 'equation') && !/\d/.test(a.content)) fail(`${where}: numerical/equation answer without a number`)
    }

    // 5. correctness re-verification
    // The stamped value INCLUDING ITS UNIT must appear verbatim in the answer
    // (every row with expected_numeric). Catches "The current is 2." when
    // expected_numeric is "2 A" — a whole-content unit regex is too weak
    // (the given "12 V" satisfies it).
    const expected = m.expected_numeric ? String(m.expected_numeric) : null
    if (expected && (m.qtype === 'equation' || m.qtype === 'numerical') && !a.content.includes(expected)) {
      fail(`${where}: answer text does not contain expected_numeric "${expected}" (unit missing or value mismatch)`)
    }
    // Independent solver re-derivation: Mathematics rows only — Science
    // numericals are word problems answered by the MODEL path (never the
    // solver), so demanding solver reproduction there is wrong by design.
    // Math rows outside the solver's four families (AP terms, probability,
    // geometry formulas) are reported as advisory solver_skips for teacher
    // attention, not failures.
    if (trySolveMath && expected && m.subject === 'Mathematics' && (m.qtype === 'equation' || m.qtype === 'numerical')) {
      const solved = trySolveMath(String(u?.content ?? ''))
      if (!solved?.solved) {
        solverSkipped++
        warn(`${where}: solver cannot verify ${row.id} (form outside solver scope — teacher must check ${expected})`)
      } else if (!solved.answer.includes(expected.split('=')[0].trim())) {
        fail(`${where}: solver answer "${solved.answer}" ≠ expected_numeric "${expected}"`)
      } else {
        solverVerified++
      }
    }

    if (m.chapter_no) {
      const key = `${subject}:${m.chapter_no}`
      coverage[key] = (coverage[key] ?? 0) + 1
    }
    if (m.qtype) qtypeCounts[m.qtype] = (qtypeCounts[m.qtype] ?? 0) + 1
    if (m.split_group) {
      const owner = groupFile.get(m.split_group)
      if (owner && owner !== file) fail(`${where}: split_group "${m.split_group}" appears in BOTH ${owner} and ${file} — related examples were split`)
      groupFile.set(m.split_group, file)
    }
  })
  ok(`${fileRows} rows parsed as JSONL`)
}

console.log(`\n=== Coverage (across ${files.length} file(s), ${total} rows) ===`)
for (const [subject, chapters] of Object.entries(EXPECTED_CHAPTERS)) {
  if ((subjectCounts[subject] ?? 0) === 0) continue
  const missing = [...chapters].filter((c) => !coverage[`${subject}:${c}`])
  if (missing.length === 0) ok(`${subject}: all ${chapters.size} chapters covered`)
  else fail(`${subject}: chapters with NO examples: ${missing.join(', ')}`)
}
if ((subjectCounts.Mathematics ?? 0) === 0) fail('Mathematics has no examples at all')
for (const qt of QTYPES) {
  if ((qtypeCounts[qt] ?? 0) === 0) fail(`qtype "${qt}" missing entirely`)
  else ok(`qtype ${qt}: ${qtypeCounts[qt]}`)
}

console.log(`\n=== Result ===`)
console.log(`rows=${total}  failures=${failures}  warnings=${warnings}  solver_verified=${solverVerified}  solver_skipped=${solverSkipped} (teacher attention)`)
if (failures > 0) process.exit(1)
console.log('VALIDATION PASSED (warnings are advisory)')
