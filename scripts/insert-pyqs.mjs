#!/usr/bin/env node
/**
 * Insert extracted PYQ rows into the `pyqs` table and index them for RAG,
 * replicating exactly what the app's master-actions 'pyqs' action does
 * (insert → syncPyqChunk: delete old chunks for the pyq, embed content with
 * the local Ollama model (best-effort — a null embedding still leaves the
 * chunk searchable by keyword), insert a chunk row with status 'approved').
 *
 * Staged review decisions applied (authorized 2026-12-23):
 *  - rows auto-flagged 'figure' by the extractor (ingest/pyqs/flag-patterns.json)
 *    are archived — they are figure-dependent or garbled at the source and are
 *    excluded from student flows (every student-facing query filters
 *    status='active'). Per-question, never per-set Q-number lists.
 *  - Q17–Q20-style Assertion/Reason rows get the paper's own printed code
 *    legend prepended verbatim so the questions are self-contained.
 *
 * BATCH MODE: accepts MULTIPLE files, a directory (every out-*.json inside) or
 * a glob (e.g. "ingest/pyqs/out-31-3-*.json"). Files already in the database
 * are skipped unless --replace is given, so re-running a whole directory is
 * safe: new sets get inserted, existing ones are left alone (or replaced).
 *
 * Runs on YOUR machine against .env.local (the app env), because embeddings
 * need your local Ollama and the service-role key never leaves your box.
 *
 * Usage:
 *   node --env-file=.env.local scripts/insert-pyqs.mjs ingest/pyqs [--dry-run] [--replace]
 *   node --env-file=.env.local scripts/insert-pyqs.mjs ingest/pyqs/out-31-1-1.json [--dry-run] [--replace]
 *   node --env-file=.env.local scripts/insert-pyqs.mjs "ingest/pyqs/out-31-3-*.json" [--replace]
 *
 * Explicit set-*.json fixture arguments are accepted and mapped to their
 * sibling out-*.json extractor output (a clear error is raised if the
 * fixture has not been extracted yet).
 *
 *   --dry-run  show what would be inserted, write nothing
 *   --replace  delete existing rows for the same subject+year+exam (and their
 *              chunks) first — re-run after fixing data or to backfill
 *              embeddings once Ollama is reachable
 *   --activate-figures  insert rows flagged 'figure' as ACTIVE instead of
 *              archived — only after their document's pages have rendered
 *              images (scripts/render-page-images.mjs), so the diagrams the
 *              questions depend on are visible to students again
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { dirname, join, resolve, basename } from 'node:path'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const OLLAMA = process.env.OLLAMA_BASE_URL
const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text'
const BASIC_AUTH = process.env.OLLAMA_BASIC_AUTH

const args = process.argv.slice(2)
const rawPaths = args.filter((a) => !a.startsWith('--'))
const flags = args.filter((a) => a.startsWith('--'))
const dryRun = flags.includes('--dry-run')
const replace = flags.includes('--replace')
// --activate-figures: rows the extractor flagged 'figure' (archived because the
// printed diagram was lost in text extraction) are inserted as ACTIVE instead —
// their diagrams are visible again via the page images (scripts/render-page-images.mjs).
// A set whose document has no rendered page images yet is NOT activated (warned).
const activateFigures = flags.includes('--activate-figures')

if (rawPaths.length === 0) {
  console.error('Usage: node --env-file=.env.local scripts/insert-pyqs.mjs <file.json | directory | glob> [...] [--dry-run] [--replace]')
  process.exit(1)
}

if (!URL_ || !KEY) {
  if (dryRun) console.warn('(no Supabase env — dry-run only)\n')
  else {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/insert-pyqs.mjs ...')
    process.exit(1)
  }
}

// ---- Staged review decisions ----
// Archive rule is PER-QUESTION, not per-set: rows auto-flagged 'figure' by the
// extractor (ingest/pyqs/flag-patterns.json) are figure-dependent or garbled
// at the source and are excluded from student flows.
const ARCHIVE_FLAG = 'figure'
// The paper's own printed A/R code legend (prepended verbatim to those rows).
const AR_LEGEND = `For Questions number 17 to 20, two statements are given — one labelled as Assertion (A) and the other labelled as Reason (R). Select the correct answer to these questions from the codes (A), (B), (C) and (D) as given below.
(A) Both Assertion (A) and Reason (R) are true and Reason (R) is the correct explanation of Assertion (A).
(B) Both Assertion (A) and Reason (R) are true, but Reason (R) is not the correct explanation of Assertion (A).
(C) Assertion (A) is true, but Reason (R) is false.
(D) Assertion (A) is false, but Reason (R) is true.`
const LEGEND_FOR = new Set(['Q17', 'Q18', 'Q19', 'Q20'])

const map = JSON.parse(readFileSync(new URL('../ingest/pyqs/chapter-map.json', import.meta.url), 'utf8'))

/** Expand file/dir/glob arguments into a list of out-*.json files. */
function expandPaths(paths) {
  const out = []
  for (const p of paths) {
    const resolved = resolve(p)
    if (existsSync(resolved) && statSync(resolved).isDirectory()) {
      const files = readdirSync(resolved).filter((f) => /^out-.*\.json$/.test(f)).sort()
      if (files.length === 0) console.warn(`(no out-*.json files in ${p})`)
      out.push(...files.map((f) => join(resolved, f)))
    } else if (p.includes('*')) {
      const targetDir = resolve(dirname(p))
      const pattern = p.split(/[\\/]/).pop() // the glob filename part
      const re = new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$')
      const files = readdirSync(targetDir).filter((f) => re.test(f)).sort()
      if (files.length === 0) console.warn(`(no files match ${p})`)
      out.push(...files.map((f) => join(targetDir, f)))
    } else {
      let target = resolved
      // Convenience: a set-*.json fixture argument is mapped to its sibling
      // out-*.json extractor output, which is what this script consumes.
      if (/^set-.*\.json$/.test(basename(target))) {
        const derived = join(dirname(target), basename(target).replace(/^set-/, 'out-'))
        if (existsSync(derived)) {
          console.warn(`(fixture ${basename(target)} given — using extractor output ${basename(derived)})`)
          target = derived
        }
      }
      out.push(target)
    }
  }
  return [...new Set(out)]
}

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

async function processFile(inputPath, admin) {
  const paper = JSON.parse(readFileSync(inputPath, 'utf8'))
  if (!Array.isArray(paper.rows)) {
    throw new Error('no "rows" array in this file — insert consumes out-*.json extractor outputs (run scripts/extract-pyqs.mjs on the set-*.json fixture first)')
  }
  // Figure rows stay archived unless --activate-figures AND the document's
  // pages actually have rendered images (otherwise the question would be
  // unanswerable again).
  let figuresActive = false
  if (activateFigures && admin && paper.rows.some((r) => r.flag === ARCHIVE_FLAG)) {
    const docId = paper.rows[0].document_id
    const { count: imgCount, error: imgErr } = await admin
      .from('document_pages')
      .select('id', { count: 'exact', head: true })
      .eq('document_id', docId)
      .not('image_path', 'is', null)
    if (imgErr) {
      console.warn(`(image check failed: ${imgErr.message} — figure rows stay archived)`)
    } else if ((imgCount ?? 0) > 0) {
      figuresActive = true
    } else {
      console.warn('(no page images rendered for this document yet — figure rows stay archived; run scripts/render-page-images.mjs first)')
    }
  }
  const rows = paper.rows.map((r) => {
    const questionText = LEGEND_FOR.has(r.question_no) ? `${AR_LEGEND}\n\n${r.question_text}` : r.question_text
    const archived = r.flag === ARCHIVE_FLAG && !figuresActive
    return {
      subject_id: map.subject_id,
      year: r.year,
      exam: r.exam,
      question_no: r.question_no,
      question_text: questionText,
      marks: r.marks,
      answer_text: null, // question papers have no printed answers
      chapter_id: r.chapter_number ? map.chapter_ids[String(r.chapter_number)] : null,
      status: archived ? 'archived' : 'active'
    }
  })
  if (figuresActive) {
    console.log('(--activate-figures: page images exist for this document — figure rows inserted ACTIVE; diagrams are visible on the original page images)')
  }
  const archivedNos = rows.filter((r) => r.status === 'archived').map((r) => r.question_no)
  console.log(`\n=== ${paper.stats.paper} (${inputPath.split(/[\\/]/).pop()})`)
  console.log(`Rows  : ${rows.length} (${rows.length - archivedNos.length} active, ${archivedNos.length} archived: ${archivedNos.join(', ') || '—'})`)
  console.log(`Marks : ${rows.reduce((s, r) => s + (r.marks ?? 0), 0)}`)

  if (dryRun) {
    console.log('DRY RUN — nothing written.')
    return { paper: paper.stats.paper, inserted: 0, active: rows.length - archivedNos.length, archived: archivedNos.length, embedded: 0, unembedded: 0, skipped: true }
  }

  // Idempotency: skip sets already present unless --replace
  const exam = rows[0].exam
  const { data: existing, count: existingCount } = await admin
    .from('pyqs')
    .select('id', { count: 'exact' })
    .eq('subject_id', map.subject_id)
    .eq('year', rows[0].year)
    .eq('exam', exam)
  if ((existingCount ?? 0) > 0 && !replace) {
    console.log(`Already present (${existingCount} rows) — skipping. Use --replace to delete and re-insert.`)
    return { paper: paper.stats.paper, inserted: 0, active: 0, archived: 0, embedded: 0, unembedded: 0, skipped: true }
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
  const active = inserted.filter((r) => r.status === 'active')
  const original = new Map(paper.rows.map((r) => [r.question_no, r]))
  let embedded = 0
  let unembedded = 0
  const BATCH = 8
  for (let i = 0; i < active.length; i += BATCH) {
    const slice = active.slice(i, i + BATCH)
    let vectors = slice.map(() => null)
    try {
      vectors = await embedBatch(slice.map((r) => {
        const o = original.get(r.question_no)
        return LEGEND_FOR.has(r.question_no) ? `${AR_LEGEND}\n\n${o.question_text}` : o.question_text
      }))
    } catch (err) {
      console.warn(`Embedding unavailable (${err.message}); chunks stored without vectors — keyword search still works. Re-run with --replace once Ollama is reachable to backfill.`)
    }
    const chunkRows = slice.map((r, j) => {
      const o = original.get(r.question_no)
      const content = LEGEND_FOR.has(r.question_no) ? `${AR_LEGEND}\n\n${o.question_text}` : o.question_text
      if (vectors[j]) embedded++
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
  console.log(`RAG: ${embedded} chunks embedded, ${unembedded} stored without vectors (keyword-searchable).`)
  return { paper: paper.stats.paper, inserted: inserted.length, active: active.length, archived: archivedNos.length, embedded, unembedded, skipped: false }
}

async function main() {
  const files = expandPaths(rawPaths)
  if (files.length === 0) {
    console.error('Nothing to process.')
    process.exit(1)
  }
  if (files.length > 1) console.log(`Batch: ${files.length} file(s)`)

  const admin = dryRun && !URL_ ? null : createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } })
  const results = []
  for (const file of files) {
    try {
      results.push(await processFile(file, admin))
    } catch (err) {
      console.error(`FAILED ${file}: ${err.message}`)
      results.push({ paper: file, inserted: 0, active: 0, archived: 0, embedded: 0, unembedded: 0, failed: true })
    }
  }

  if (results.length > 1) {
    console.log('\n===== BATCH SUMMARY =====')
    for (const r of results) {
      const tag = r.failed ? 'FAILED' : r.skipped ? 'skipped' : 'done'
      console.log(`[${tag}] ${r.paper}: +${r.inserted} rows (${r.active} active / ${r.archived} archived), ${r.embedded} embedded${r.unembedded ? `, ${r.unembedded} without vectors` : ''}`)
    }
    const ins = results.reduce((s, r) => s + r.inserted, 0)
    const emb = results.reduce((s, r) => s + r.embedded, 0)
    console.log(`Total: ${ins} rows inserted, ${emb} chunks embedded.`)
  }
}

await main()
