#!/usr/bin/env node
/**
 * Export one indexed question-paper document to the set-*.json shape that
 * extract-pyqs.mjs consumes:
 *
 *   { document_id, title, source, year, set, pages: [{ p, t }] }
 *
 * Usage:
 *   node --env-file=.env.local scripts/export-paper-pages.mjs <docIdPrefix|title-part> ingest/pyqs/set-31-8-1.json
 *
 * The doc must be indexed (pages extracted) — run this AFTER the master-UI
 * "Approve & index" step. Pages are exported verbatim from document_pages;
 * nothing is invented here either.
 */
import { writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_ || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/export-paper-pages.mjs …')
  process.exit(1)
}
const supabase = createClient(URL_, KEY, { auth: { persistSession: false } })

const [query = '', outFile = ''] = process.argv.slice(2)
if (!query || !outFile) {
  console.error('Usage: node --env-file=.env.local scripts/export-paper-pages.mjs <docIdPrefix|title-part> <out.json>')
  process.exit(1)
}

// match by id prefix or title substring
const byId = await supabase.from('documents').select('id, kind, title, ai_meta').limit(200)
if (byId.error) throw byId.error
const doc = byId.data.find((d) => d.id.startsWith(query) || (d.title ?? '').toLowerCase().includes(query.toLowerCase()))
if (!doc) {
  console.error(`No document matches "${query}"`)
  process.exit(1)
}
console.log(`Doc      : ${doc.id} "${doc.title}"`)

const { data: pages, error } = await supabase
  .from('document_pages')
  .select('page_number, content')
  .eq('document_id', doc.id)
  .order('page_number')
if (error) throw error
if (!pages?.length) {
  console.error('This document has no pages — run the master-UI Extract → Approve & index flow first.')
  process.exit(1)
}

// "Science E2 May 2026 (set 31-8-1)" → year 2026, set 31-8-1, exam label
const setM = doc.title.match(/\(set\s*([^)]+)\)/i)
const yearM = doc.title.match(/\b(20\d{2})\b/)
const year = Number(yearM?.[1] ?? 0) || null
// Exam label: the session name from the title, used by extract-pyqs as
// `"<exam_label> (set <set>)"`; overridable with --exam-label=...
const e2M = doc.title.match(/E2\s+May\s+(20\d{2})/i)
const examLabel = (process.argv.find((a) => a.startsWith('--exam-label=')) || '').split('=')[1] || (e2M ? `E2 May ${e2M[1]} Exam` : undefined)
const out = {
  document_id: doc.id,
  title: doc.title,
  source: doc.ai_meta?.source_rel ?? doc.ai_meta?.source ?? 'export-paper-pages',
  year,
  ...(examLabel ? { exam_label: examLabel } : {}),
  set: setM ? setM[1].trim() : null,
  pages: pages.map((p) => ({ p: p.page_number, t: p.content ?? '' }))
}
if (!out.set) console.error('(warn) no "(set …)" in the title — extract-pyqs will not know the set code')
if (!out.year) console.error('(warn) no year found in the title — fix "year" in the JSON by hand')

writeFileSync(outFile, JSON.stringify(out, null, 1))
const totalChars = out.pages.reduce((a, p) => a + (p.t ?? '').length, 0)
console.log(`Pages    : ${out.pages.length} (${totalChars} chars)`)
console.log(`year/set : ${out.year ?? '—'} / ${out.set ?? '—'}`)
console.log(`Wrote    : ${outFile}`)
console.log('Next     : node scripts/extract-pyqs.mjs ' + outFile + ' ingest/pyqs/out-<set>.json')
