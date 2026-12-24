#!/usr/bin/env node
/**
 * Restore the private `documents` storage bucket from local PDFs.
 *
 * WHY: the bucket can end up empty while the `documents` rows (and their
 * extracted pages) are intact — every render/download then fails with
 * "Object not found". Two recovery modes:
 *
 *  A) LEDGER (default) — content/pdfs/.ingested.json (written by
 *     scripts/ingest-local.mjs) maps each source PDF to the document id it
 *     was registered as; each file is uploaded to the exact storage_path
 *     already recorded in the DB. Use --pdfs <dir> if the folder moved.
 *
 *  B) --match-text — no ledger needed. Every *.pdf in the folder is
 *     text-matched (poppler pdftotext, first 2 pages) against the extracted
 *     document_pages content in the DB; unambiguous winners are uploaded to
 *     their document's storage_path. Near-duplicate scans (the same paper in
 *     several variants) are reported as AMBIGUOUS rather than guessed — pin
 *     them manually with --assign <file.pdf>=<docIdPrefix> (repeatable).
 *
 * Common usage:
 *   node --env-file=.env.local scripts/reupload-pdfs.mjs [--dry-run]
 *   node --env-file=.env.local scripts/reupload-pdfs.mjs --match-text [--dry-run] [--pdfs D:\path\to\pdfs]
 *
 * After a successful run: node --env-file=.env.local scripts/render-page-images.mjs
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!URL_ || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/reupload-pdfs.mjs ...')
  process.exit(1)
}

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const matchText = argv.includes('--match-text')
const pdfsIdx = argv.indexOf('--pdfs')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PDF_DIR = pdfsIdx >= 0 ? resolve(argv[pdfsIdx + 1]) : join(ROOT, 'content', 'pdfs')

// Manual pins for ambiguous matches: --assign "file.pdf=96b62096"
const assigns = []
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--assign' && argv[i + 1]) assigns.push(argv[i + 1])
}

const supabase = createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } })

function walkPdfFiles(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith('.')) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walkPdfFiles(full))
    else if (entry.toLowerCase().endsWith('.pdf')) out.push(full)
  }
  return out
}

async function loadDocs() {
  const { data, error } = await supabase.from('documents').select('id, title, storage_path')
  if (error) throw error
  return data ?? []
}

async function uploadPdf(doc, localPath) {
  const buf = readFileSync(localPath)
  const { error } = await supabase.storage
    .from('documents')
    .upload(doc.storage_path, buf, { contentType: 'application/pdf', upsert: true })
  return { ok: !error, size: buf.length, err: error?.message }
}

// ---------- Mode A: ledger restore ----------

async function restoreFromLedger() {
  const LEDGER = join(PDF_DIR, '.ingested.json')
  if (!existsSync(LEDGER)) {
    console.error(`Ledger not found: ${LEDGER}`)
    console.error('Options:')
    console.error('  • pass the folder ingest-local.mjs used:      --pdfs D:\\projects\\Test\\content\\pdfs')
    console.error('  • or match PDFs by their text (no ledger):    --match-text  (put the PDFs in a folder, pass --pdfs)')
    process.exit(1)
  }
  const ledger = JSON.parse(readFileSync(LEDGER, 'utf8'))
  const docs = await loadDocs()
  const docById = new Map(docs.map((d) => [d.id, d]))

  console.log(`Ledger    : ${LEDGER} (${Object.keys(ledger).length} entries)`)
  console.log(`Documents : ${docs.length} rows\n`)

  let uploaded = 0
  const noDoc = []
  const noFile = []
  for (const [rel, docId] of Object.entries(ledger)) {
    const doc = docById.get(docId)
    if (!doc) {
      noDoc.push(rel)
      continue
    }
    const local = join(PDF_DIR, rel)
    if (!existsSync(local)) {
      noFile.push(`${rel} (doc ${doc.id.slice(0, 8)} "${doc.title}")`)
      continue
    }
    if (dryRun) {
      console.log(`  would upload: ${rel} → ${doc.id.slice(0, 8)} ${doc.storage_path}`)
      uploaded++
      continue
    }
    const r = await uploadPdf(doc, local)
    if (!r.ok) {
      console.error(`  ✗ ${rel} → ${doc.storage_path}: ${r.err}`)
      continue
    }
    uploaded++
    console.log(`  ✓ ${rel} → ${doc.id.slice(0, 8)} (${(r.size / 1024 / 1024).toFixed(1)} MB)`)
  }

  const covered = new Set(Object.values(ledger))
  const uncovered = docs.filter((d) => !covered.has(d.id))

  console.log(`\n=== Result: ${dryRun ? 'would upload' : 'uploaded'} ${uploaded}`)
  if (noDoc.length) console.log(`Ledger entries with no documents row (skipped): ${noDoc.length}\n  ${noDoc.join('\n  ')}`)
  if (noFile.length) console.log(`Local PDFs missing on disk (skipped): ${noFile.length}\n  ${noFile.join('\n  ')}`)
  if (uncovered.length) {
    console.log(`Documents NOT in the ledger (no auto-recovery): ${uncovered.length}`)
    for (const d of uncovered) console.log(`  ${d.id.slice(0, 8)}  ${d.title}`)
  }
  printNext(uploaded)
}

// ---------- Mode B: match by text ----------

const norm = (s) => (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const wordSet = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 1))

function jaccard(a, b) {
  if (a.size === 0 || b.size === 0) return 0
  let inter = 0
  for (const w of a) if (b.has(w)) inter++
  return inter / (a.size + b.size - inter)
}

function pdfText(pdfPath, pages = 2) {
  try {
    return execFileSync('pdftotext', ['-f', '1', '-l', String(pages), pdfPath, '-'], {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 30_000
    }).toString('utf8')
  } catch {
    return ''
  }
}

async function matchByText() {
  if (!existsSync(PDF_DIR)) {
    console.error(`PDF folder not found: ${PDF_DIR} — pass --pdfs <folder with the recovered PDFs>`)
    process.exit(1)
  }
  const pdfs = walkPdfFiles(PDF_DIR)
  if (pdfs.length === 0) {
    console.error(`No PDFs under ${PDF_DIR}`)
    process.exit(1)
  }

  const docs = await loadDocs()
  const { data: pages, error } = await supabase
    .from('document_pages')
    .select('document_id, page_number, content')
    .in('page_number', [1, 2])
  if (error) throw error
  const docWords = new Map()
  for (const p of pages ?? []) {
    const cur = docWords.get(p.document_id) ?? ''
    docWords.set(p.document_id, `${cur}\n${p.content ?? ''}`)
  }
  const docSets = new Map()
  for (const d of docs) docSets.set(d.id, wordSet(docWords.get(d.id) ?? ''))
  const noTextDocs = docs.filter((d) => (docSets.get(d.id)?.size ?? 0) < 20)

  console.log(`PDFs      : ${pdfs.length} under ${relative(process.cwd(), PDF_DIR) || PDF_DIR}`)
  console.log(`Documents : ${docs.length} rows (${noTextDocs.length} have too little page text to match)`)
  console.log(`Matching  : pdftotext pages 1-2, word-Jaccard ≥ 0.70 and ≥ 1.15× runner-up\n`)

  // ---- automatic matching ----
  const matched = new Map() // docId → pdf path
  const results = [] // { pdf, best, j1, second, j2, words }
  for (const pdf of pdfs) {
    const text = pdfText(pdf)
    const set = wordSet(text)
    if (set.size < 20) {
      results.push({ pdf, words: set.size })
      continue
    }
    const scored = docs
      .map((d) => ({ d, j: jaccard(set, docSets.get(d.id) ?? new Set()) }))
      .sort((a, b) => b.j - a.j)
    const best = scored[0]
    const runner = scored[1]
    const confident = best.j >= 0.98 || (best.j >= 0.7 && best.j >= 1.15 * (runner?.j ?? 0))
    results.push({ pdf, best: best.d, j1: best.j, second: runner?.d, j2: runner?.j ?? 0, words: set.size, confident })
  }

  // ---- manual pins override ambiguity ----
  for (const pin of assigns) {
    const eq = pin.lastIndexOf('=')
    if (eq < 0) {
      console.error(`(--assign "${pin}" ignored — expected <file.pdf>=<docIdPrefix>)`)
      continue
    }
    const filePart = pin.slice(0, eq).trim().toLowerCase()
    const docPart = pin.slice(eq + 1).trim()
    const pdf = pdfs.find((p) => p.toLowerCase().endsWith(filePart) || p.toLowerCase().replace(/\\/g, '/').endsWith(filePart.replace(/\\/g, '/')))
    const doc = docs.find((d) => d.id.startsWith(docPart))
    if (!pdf) console.error(`(--assign "${pin}" ignored — PDF "${filePart}" not found in folder)`)
    else if (!doc) console.error(`(--assign "${pin}" ignored — no document id starts with "${docPart}")`)
    else {
      const prev = results.find((r) => r.pdf === pdf)
      Object.assign(prev, { best: doc, j1: prev.j1 ?? 0, confident: true, pinned: true })
    }
  }

  let uploaded = 0
  for (const r of results) {
    const rel = relative(PDF_DIR, r.pdf)
    if (!r.best) {
      console.log(`  ? ${rel} — no text extracted (${r.words} words; scanned PDF?) — unmatched`)
      continue
    }
    if (!r.confident) {
      if (r.j1 < 0.5) {
        console.log(`  · ${rel} — NO MATCH (best candidate ${r.best ? `${r.best.id.slice(0, 8)} "${r.best.title}" at ${(r.j1 * 100).toFixed(0)}%` : '—'} — likely never ingested; ignored)`)
      } else {
        console.log(`  ~ ${rel} — AMBIGUOUS: best ${r.best.id.slice(0, 8)} "${r.best.title}" (${(r.j1 * 100).toFixed(0)}%) vs ${r.second ? `${r.second.id.slice(0, 8)} "${r.second.title}" (${(r.j2 * 100).toFixed(0)}%)` : '—'} — pin with --assign if you know the right one`)
      }
      continue
    }
    if (matched.has(r.best.id)) {
      console.log(`  ~ ${rel} — document ${r.best.id.slice(0, 8)} already matched by ${relative(PDF_DIR, matched.get(r.best.id))} — skipped`)
      continue
    }
    if (dryRun) {
      console.log(`  ✓ ${rel} → ${r.best.id.slice(0, 8)} "${r.best.title}" (${(r.j1 * 100).toFixed(0)}%${r.pinned ? ', pinned' : ''}) — would upload`)
      matched.set(r.best.id, r.pdf)
      uploaded++
      continue
    }
    const up = await uploadPdf(r.best, r.pdf)
    if (!up.ok) {
      console.error(`  ✗ ${rel} → ${r.best.storage_path}: ${up.err}`)
      continue
    }
    matched.set(r.best.id, r.pdf)
    uploaded++
    console.log(`  ✓ ${rel} → ${r.best.id.slice(0, 8)} "${r.best.title}" (${(r.j1 * 100).toFixed(0)}%${r.pinned ? ', pinned' : ''}; ${(up.size / 1024 / 1024).toFixed(1)} MB)`)
  }

  const stillMissing = docs.filter((d) => !matched.has(d.id))
  console.log(`\n=== Result: ${dryRun ? 'would upload' : 'uploaded'} ${uploaded} of ${pdfs.length} PDFs; ${matched.size}/${docs.length} documents now have a PDF`)
  if (stillMissing.length) {
    console.log(`Documents still missing a source PDF: ${stillMissing.length}`)
    for (const d of stillMissing) console.log(`  ${d.id.slice(0, 8)}  ${d.title}`)
    console.log('(Recover more PDFs into the folder and re-run — it is idempotent; matched docs are skipped.')
    console.log(' Docs whose scans exist only as re-scan variants may need --assign pins or may stay PDF-less:')
    console.log(' the app degrades gracefully — no page images for those documents, figure rows stay archived.)')
  }
  printNext(uploaded)
}

function printNext(uploaded) {
  if (!dryRun && uploaded > 0) {
    console.log('\nNext: node --env-file=.env.local scripts/render-page-images.mjs')
  } else if (dryRun) {
    console.log('\nDRY RUN — nothing written. Re-run without --dry-run to upload.')
  }
}

async function main() {
  if (matchText) await matchByText()
  else await restoreFromLedger()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
