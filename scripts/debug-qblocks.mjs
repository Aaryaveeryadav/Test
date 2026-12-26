#!/usr/bin/env node
/**
 * Print the raw extracted lines of specific questions from a set-*.json (or
 * out-*.json) file — the fastest way to see WHY marks/chapters misparse on
 * OCR'd pages. Nothing touches the DB.
 *
 * Usage: node scripts/debug-qblocks.mjs ingest/pyqs/set-31-7-1.json Q1,Q19,Q29
 *        node scripts/debug-qblocks.mjs ingest/pyqs/set-31-8-3.json Q17
 */
import { readFileSync } from 'node:fs'
import { cleanPage, extractQuestions } from './extract-pyqs.mjs'

const [file, qArg] = process.argv.slice(2)
if (!file || !qArg) {
  console.error('Usage: node scripts/debug-qblocks.mjs <set-*.json> <Q1,Q19,…>')
  process.exit(1)
}
const paper = JSON.parse(readFileSync(file, 'utf8'))
const englishPages = paper.pages.filter((p) => p.t && !/[\u0900-\u097F]/.test(p.t))
const text = englishPages.map((p) => cleanPage(p.t)).join('\n')
const questions = extractQuestions(text)
const wanted = new Set(qArg.split(',').map((s) => s.trim().replace(/^Q/i, '')))
for (const q of questions) {
  if (!wanted.has(String(q.no))) continue
  console.log(`--- Q${q.no} ---`)
  console.log(q.lines.join('\n'))
}
const found = questions.filter((q) => wanted.has(String(q.no))).map((q) => `Q${q.no}`)
const missing = [...wanted].filter((n) => !found.includes(`Q${n}`))
if (missing.length) console.log(`(not found in this paper: ${missing.map((n) => `Q${n}`).join(', ')})`)
