#!/usr/bin/env node
/**
 * Render a human-readable review markdown from an extract-pyqs output file.
 * Usage: node scripts/render-pyq-review.mjs ingest/pyqs/out-31-1-1.json ingest/pyqs/chapter-map.json
 */

import { readFileSync, writeFileSync } from 'node:fs'

const [outPath, mapPath] = process.argv.slice(2)
const out = JSON.parse(readFileSync(outPath, 'utf8'))
const map = JSON.parse(readFileSync(mapPath, 'utf8'))

const SECTION_OF = (n) => (n <= 20 ? 'A' : n <= 26 ? 'B' : n <= 33 ? 'C' : n <= 36 ? 'D' : 'E')
const chTitle = (num) => {
  const ch = map.chapters.find((c) => c.number === num)
  return ch ? `Ch ${num} — ${ch.title}` : `Ch ${num}`
}

// Review flags: known content caveats, one line each. 'flag' lines are printed verbatim below.
const FLAGS = {
  Q1: ['minor', 'subscripts lost by OCR: "(M : M )" is the printed M_H : M_O mass ratio'],
  Q2: ['minor', 'option subscripts lost: all four options read "Al O and MgO" — the printed options are Al₂O₃/MgO variants, indistinguishable until subscripts restored'],
  Q3: ['minor', 'pH table is an image not present in the indexed text; options remain self-contained'],
  Q7: ['figure', 'figure-only question: the electron-transfer diagrams (the options) are not in the indexed text — question text is unusable for practice without the figure'],
  Q11: ['minor', 'subscript lost: "F generation" is the printed F₁'],
  Q12: ['figure', 'glucose-breakdown pathway diagram (sites a and b) is not in the indexed text'],
  Q17: ['note', 'assertion-reason: the printed A–D code legend is on the paper but not embedded in each question row (kept verbatim per question only)'],
  Q18: ['note', 'assertion-reason: A–D code legend not embedded (see Q17)'],
  Q19: ['note', 'assertion-reason: A–D code legend not embedded (see Q17)'],
  Q20: ['note', 'assertion-reason: A–D code legend not embedded (see Q17)'],
  Q21: ['figure', 'experiment diagram (test tube setup) is not in the indexed text'],
  Q23: ['choice', 'internal choice: alternatives (a) and (b) kept inline in one row, as printed'],
  Q25: ['choice', 'internal choice: alternatives (a) and (b) kept inline in one row, as printed'],
  Q28: ['choice', 'internal choice: alternatives (a) and (b) kept inline in one row, as printed'],
  Q32: ['figure', 'circuit diagram (values partially recoverable: "parallel combination of 10 and 15" resistors is in the text) not in the indexed text'],
  Q34: ['minor', 'subscripts/structure lost: "(C H )" is printed C₄H₈ (butene); "H SO ." is H₂SO₄; the "HHH / HHH" lines are the remains of printed structural formulas'],
  Q35: ['figure', 'alternative (b)(ii) depends on a flower diagram (A, B, C) not in the indexed text'],
  Q36: ['choice', 'internal choice: alternatives (a) and (b) kept inline in one row, as printed'],
  Q37: ['choice', 'internal choice in (c): both (c)(i) and (c)(ii) kept inline, as printed'],
  Q38: ['choice', 'internal choice in (c): both (c)(i) and (c)(ii) kept inline, as printed'],
  Q39: ['choice', 'internal choice in (c): both (c)(i) and (c)(ii) kept inline, as printed']
}

const kindLabel = { minor: '⚠ minor', figure: '✖ figure', note: 'ℹ note', choice: 'ℹ choice' }

let md = `# PYQ extraction review — Science, set 31-1-1 (CBSE year 2025)

**Status: STAGED — nothing has been written to the database.** No \`pyqs\` rows exist yet; insertion awaits explicit authorization.

## Provenance

- Source: indexed \`document_pages\` of document \`96b62096-1f94-4d08-a5e0-7434bc0680ea\` ("Science (set 31-1-1)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/1/1, Series 1GEFH, exam 20 Feb 2025 (year recorded as **2025**).
- Language: **English pages only** (odd pages of the bilingual paper; Hindi mirror pages skipped). Automated scan: zero Devanagari / Gurmukhi / private-use characters in the extracted rows.
- Method: deterministic parser (\`scripts/extract-pyqs.mjs\`), no AI generation. Question text is **verbatim** from the indexed pages (whitespace collapsed, page headers/footers removed). Marks come from the paper's own section instructions (A 1×20, B 2×6, C 3×7, D 5×3, E 4×3 = 80 ✓). Nothing invented: no options rewritten, no subscripts restored, no answers added (answer_text stays NULL — the question paper has no printed answers).

## Extraction stats

| Metric | Value |
| --- | --- |
| Questions | ${out.stats.questions_found} |
| Rows | ${out.stats.rows} |
| Chapter-mapped | ${out.stats.chapter_mapped} |
| Unmapped (chapter_id null) | ${out.stats.unmapped} |
| Marks total | ${out.stats.marks_total} (paper total: 80) |

| Chapter | Questions |
| --- | --- |
${Object.entries(out.stats.per_chapter).map(([k, v]) => `| ${chTitle(Number(k.slice(2)))} | ${v} |`).join('\n')}

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (\`ingest/pyqs/chapter-map.json\`); the winning chapter had to beat the runner-up by ≥15%. Every row in this set met the bar. Borderline rows worth a human glance:

${out.rows
  .filter((r) => r.runner_up_score > 0 && r.chapter_score < r.runner_up_score * 2)
  .map((r) => `- **${r.question_no}** → ${chTitle(r.chapter_number)} (score ${r.chapter_score} vs runner-up ${r.runner_up_score})`)
  .join('\n')}

## Insert mapping (for authorization)

Each row would insert into \`pyqs\` via the existing \`master-actions.ts\` 'pyqs' action:

| pyqs column | value |
| --- | --- |
| subject_id | \`070326cf-bcfe-4620-89ba-1cd1b63e0e5f\` (Class 10 Science) |
| year | \`2025\` |
| exam | \`Board Exam (set 31-1-1)\` |
| question_no | \`Q1\` … \`Q39\` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from \`ingest/pyqs/chapter-map.json\` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | \`active\` |

Note: the 'pyqs' action triggers \`syncPyqChunk(row)\` on insert — each new row is embedded and indexed for RAG. 39 inserts = 39 chunks added.

## Review notes

${out.rows
  .filter((r) => FLAGS[r.question_no])
  .map((r) => `- **${r.question_no}** (${kindLabel[FLAGS[r.question_no][0]]}): ${FLAGS[r.question_no][1]}`)
  .join('\n')}

${out.rows.filter((r) => FLAGS[r.question_no] && FLAGS[r.question_no][0] === 'figure').length > 0 ? `\n✖ **figure-flagged rows** (${out.rows.filter((r) => FLAGS[r.question_no] && FLAGS[r.question_no][0] === 'figure').map((r) => r.question_no).join(', ')}) reference diagrams that were never in the indexed text. Options: insert as-is (students see an honest incomplete question), insert with status \`archived\`, or drop them from the insert set. **Decision needed.**\n` : ''}

## Full listing (verbatim)

${out.rows
  .map((r) => {
    const flag = FLAGS[r.question_no]
    const flagLine = flag ? `\n> ${kindLabel[flag[0]]}: ${flag[1]}\n` : ''
    return `### ${r.question_no} · Section ${SECTION_OF(Number(r.question_no.slice(1)))} · ${r.marks} mark${r.marks === 1 ? '' : 's'} · ${chTitle(r.chapter_number)}${flagLine}\n\n\`\`\`\n${r.question_text}\n\`\`\``
  })
  .join('\n\n')}
`
writeFileSync(outPath.replace(/out-([^\.]+)\.json$/, 'REVIEW-$1.md'), md)
console.log('wrote', outPath.replace(/out-([^\.]+)\.json$/, 'REVIEW-$1.md'))
