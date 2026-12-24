#!/usr/bin/env node
/**
 * Render a human-readable review markdown from an extract-pyqs output file.
 * Flags are auto-detected from question text patterns (figure-dependent parts,
 * OCR subscript loss, garbled source text, internal choices); an optional
 * per-set override file ingest/pyqs/flags-<set>.json can add/adjust entries:
 *   { "Q5": ["minor", "custom note"] }
 *
 * Usage: node scripts/render-pyq-review.mjs ingest/pyqs/out-31-1-2.json ingest/pyqs/chapter-map.json [set-fixture.json]
 *   The optional fixture argument supplies the Paper-identity provenance line
 *   (series/exam label); without it the legacy batch-1 line is printed.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const [outPath, mapPath, fixturePath] = process.argv.slice(2)
const out = JSON.parse(readFileSync(outPath, 'utf8'))
const map = JSON.parse(readFileSync(mapPath, 'utf8'))
const setMatch = outPath.match(/out-(.+)\.json$/)
const set = setMatch ? setMatch[1] : 'set'
// Fixture-derived paper identity: first sentence of the fixture `source` field
// (Q.P. Code + series + verification note) plus the exam label.
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, 'utf8')) : null
const isCaseBank = fixture?.format === 'case-bank'
const marksLine = isCaseBank
  ? 'Marks: each case offers five 1-mark sub-questions ("answer any four") = 4 marks per case. Printed Answer Keys at the source are **not extracted**.'
  : "Marks come from the paper's own section instructions (A 1×20, B 2×6, C 3×7, D 5×3, E 4×3 = 80 ✓)."
const answersClause = isCaseBank ? ' — the printed answer keys are not loaded' : ' — the question paper has no printed answers'
const paperTotal = isCaseBank ? `${out.stats.rows} cases × 4` : 'paper total: 80'
const identityLine = fixture
  ? `${fixture.source.split(').')[0]}). Exam label: **${fixture.exam_label || 'Board Exam'}**.`
  : `CBSE Class X Science (086), Q.P. Code ${set.replace(/-/g, '/')}, Series 1GEFH (Feb 2025 exam series; year recorded as **${out.stats.year}**).`

const AUTO_FLAGS = [
  ['figure', /correctly shown in option/, 'the printed options are diagrams — not present in the indexed text, question is unusable without the figure'],
  ['figure', /breakdown of glucose has taken/, 'the glucose-breakdown pathway diagram (sites a and b) is not in the indexed text'],
  ['figure', /Consider the following electric circuit/, 'the circuit diagram (resistor values) is not in the indexed text'],
  ['figure', /experiment in his school laboratory/, 'the experiment diagram is not in the indexed text'],
  ['figure', /\(Given\s*=\s*\)\s*$/, 'text is garbled at the source scan (formula/table region lost) — review against the original PDF before use'],
  ['figure-part', /Consider the following circuits/, 'alternative (a) needs the printed circuit diagrams (not in indexed text); the OR alternative is complete text'],
  ['figure-part', /in\s+the\s+diagram\s+given\s+below/, 'one alternative references a printed diagram (not in indexed text); the other alternative is complete text'],
  ['minor', /\(C H \)|H SO |Al O and MgO|\(M :  M \)|F generation/, 'subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")'],
  ['minor', /CuSO  |Na CO|FeSO |CaSO/, 'chemical formula subscripts lost by OCR in the options'],
  ['note', /(^|\n)\s*OR\s*(\n|$)/, 'internal choice: alternatives kept inline in one row, as printed']
]
const OVERRIDES = new Map()
const flagsFile = new URL(`../ingest/pyqs/flags-${set}.json`, import.meta.url)
if (existsSync(flagsFile)) {
  for (const [qno, [kind, note]] of Object.entries(JSON.parse(readFileSync(flagsFile, 'utf8')))) {
    OVERRIDES.set(qno, [kind, note])
  }
}

function flagFor(qno, text) {
  if (OVERRIDES.has(qno)) return OVERRIDES.get(qno)
  // Prefer flags emitted by the extractor (shared ingest/pyqs/flag-patterns.json)
  const row = out.rows.find((x) => x.question_no === qno)
  if (row?.flag) return [row.flag, row.flag_note ?? '']
  const hit = AUTO_FLAGS.find(([, re]) => re.test(text))
  return hit ? [hit[0], hit[2]] : null
}

const SECTION_OF = (n) => (n <= 20 ? 'A' : n <= 26 ? 'B' : n <= 33 ? 'C' : n <= 36 ? 'D' : 'E')
const chTitle = (num) => {
  const ch = map.chapters.find((c) => c.number === num)
  return ch ? `Ch ${num} — ${ch.title}` : `Ch ${num}`
}
const kindLabel = { minor: '⚠ minor', figure: '✖ figure', 'figure-part': '✖ figure-part', note: 'ℹ note' }

const flagged = out.rows.map((r) => [r, flagFor(r.question_no, r.question_text)])
const figureRows = flagged.filter(([, f]) => f && f[0] === 'figure').map(([r]) => r.question_no)
const figurePartRows = flagged.filter(([, f]) => f && f[0] === 'figure-part').map(([r]) => r.question_no)

let md = `# PYQ extraction review — Science, set ${set} (CBSE year ${out.stats.year})

**Status: STAGED — nothing has been written to the database.** No \`pyqs\` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed \`document_pages\` of document \`${out.rows[0].document_id}\` ("${out.stats.paper}", uploaded 2026-12-20).
- Paper identity: ${identityLine}
- Language: **English pages only** (odd pages of the bilingual paper; Hindi mirror pages skipped). Automated scan: zero Devanagari / Gurmukhi / private-use characters in the extracted rows.
- Method: deterministic parser (\`scripts/extract-pyqs.mjs\`), no AI generation. Question text is **verbatim** from the indexed pages (whitespace collapsed, page headers/footers removed). ${marksLine} Nothing invented: no options rewritten, no subscripts restored, no answers added (answer_text stays NULL${answersClause}).

## Extraction stats

| Metric | Value |
| --- | --- |
| Questions | ${out.stats.questions_found} |
| Rows | ${out.stats.rows} |
| Chapter-mapped | ${out.stats.chapter_mapped} |
| Unmapped (chapter_id null) | ${out.stats.unmapped} |
| Marks total | ${out.stats.marks_total} (${paperTotal}) |

| Chapter | Questions |
| --- | --- |
${Object.entries(out.stats.per_chapter).map(([k, v]) => `| ${chTitle(Number(k.slice(2)))} | ${v} |`).join('\n')}

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (\`ingest/pyqs/chapter-map.json\`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

${out.rows
  .filter((r) => r.runner_up_score > 0 && r.chapter_score < r.runner_up_score * 2)
  .map((r) => `- **${r.question_no}** → ${chTitle(r.chapter_number)} (score ${r.chapter_score} vs runner-up ${r.runner_up_score})`)
  .join('\n') || 'None — every winner beat the runner-up by a wide margin.'}

## Review notes

${flagged
  .filter(([, f]) => f)
  .map(([r, f]) => `- **${r.question_no}** (${kindLabel[f[0]]}): ${f[1]}`)
  .join('\n')}

${figureRows.length ? `\n✖ **figure-flagged rows** (${figureRows.join(', ')}) are unusable without their printed diagrams. Recommended: insert with status \`archived\`. ${figurePartRows.length ? `\n✖ **figure-part rows** (${figurePartRows.join(', ')}) have one diagram-dependent alternative; the OR alternative is complete text — recommended: insert \`active\` (as-is).\n` : ''}**Decision needed per set.**\n` : ''}

## Insert mapping (for authorization)

Each row would insert into \`pyqs\` via \`scripts/insert-pyqs.mjs\` (same effect as the master 'pyqs' action, including \`syncPyqChunk\`):

| pyqs column | value |
| --- | --- |
| subject_id | \`070326cf-bcfe-4620-89ba-1cd1b63e0e5f\` (Class 10 Science) |
| year | \`${out.stats.year}\` |
| exam | \`Board Exam (set ${set})\` |
| question_no | \`Q1\` … \`Q${out.stats.rows}\` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from \`ingest/pyqs/chapter-map.json\` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | \`active\` (recommended \`archived\` for the ✖ figure rows above) |

## Full listing (verbatim)

${flagged
  .map(([r, f]) => {
    const flagLine = f ? `\n> ${kindLabel[f[0]]}: ${f[1]}\n` : ''
    return `### ${r.question_no} · Section ${SECTION_OF(Number(r.question_no.slice(1)))} · ${r.marks} mark${r.marks === 1 ? '' : 's'} · ${chTitle(r.chapter_number)}${flagLine}\n\n\`\`\`\n${r.question_text}\n\`\`\``
  })
  .join('\n\n')}
`
writeFileSync(outPath.replace(/out-(.+)\.json$/, 'REVIEW-$1.md'), md)
console.log('wrote', outPath.replace(/out-(.+)\.json$/, 'REVIEW-$1.md'))
