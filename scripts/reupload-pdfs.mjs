#!/usr/bin/env node
/**
 * Re-upload the source PDFs to the private `documents` storage bucket.
 *
 * WHY: the bucket can end up empty while the `documents` rows (and their
 * extracted pages) are intact — every render/download then fails with
 * "Object not found". The ingest ledger `content/pdfs/.ingested.json`
 * (written by scripts/ingest-local.mjs) maps each source PDF's relative
 * path to the document id it was registered as, so the exact storage_path
 * recorded in the database can be restored byte-for-byte from local files.
 *
 * Usage:
 *   node --env-file=.env.local scripts/reupload-pdfs.mjs [--dry-run] [--pdfs <path-to-content-pdfs>]
 *
 * After this completes, re-run scripts/render-page-images.mjs.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!URL_ || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/reupload-pdfs.mjs ...')
  process.exit(1)
}

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const pdfsIdx = argv.indexOf('--pdfs')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_PDF_DIR = join(ROOT, 'content', 'pdfs')
const PDF_DIR = pdfsIdx >= 0 ? resolve(argv[pdfsIdx + 1]) : DEFAULT_PDF_DIR
const LEDGER = join(PDF_DIR, '.ingested.json')

if (!existsSync(LEDGER)) {
  console.error(`Ledger not found: ${LEDGER}`)
  console.error('Pass the folder that ingest-local.mjs used: --pdfs D:\\projects\\Test\\content\\pdfs')
  process.exit(1)
}

const supabase = createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } })

/** Collect *.pdf files under a directory, keyed by forward-slash relative path. */
function walkPdfFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith('.')) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walkPdfFiles(full))
    else if (entry.toLowerCase().endsWith('.pdf')) out.push(full)
  }
  return out
}

async function main() {
  const ledger = JSON.parse(readFileSync(LEDGER, 'utf8'))
  const { data: docs, error } = await supabase.from('documents').select('id, title, storage_path')
  if (error) throw error
  const docById = new Map((docs ?? []).map((d) => [d.id, d]))

  console.log(`Ledger    : ${LEDGER} (${Object.keys(ledger).length} entries)`)
  console.log(`Documents : ${(docs ?? []).length} rows\n`)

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
    const buf = readFileSync(local)
    const { error: upErr } = await supabase.storage
      .from('documents')
      .upload(doc.storage_path, buf, { contentType: 'application/pdf', upsert: true })
    if (upErr) {
      console.error(`  ✗ ${rel} → ${doc.storage_path}: ${upErr.message}`)
      continue
    }
    uploaded++
    console.log(`  ✓ ${rel} → ${doc.id.slice(0, 8)} (${(buf.length / 1024 / 1024).toFixed(1)} MB)`)
  }

  // Documents without a ledger entry (e.g. uploaded through the UI) — their
  // source files are not auto-recoverable from here.
  const covered = new Set(Object.values(ledger))
  const uncovered = (docs ?? []).filter((d) => !covered.has(d.id))

  console.log(`\n=== Result: ${dryRun ? 'would upload' : 'uploaded'} ${uploaded}`)
  if (noDoc.length) console.log(`Ledger entries with no documents row (skipped): ${noDoc.length}\n  ${noDoc.join('\n  ')}`)
  if (noFile.length) console.log(`Local PDFs missing on disk (skipped): ${noFile.length}\n  ${noFile.join('\n  ')}`)
  if (uncovered.length) {
    console.log(`Documents NOT in the ledger (upload these manually if you have the files): ${uncovered.length}`)
    for (const d of uncovered) console.log(`  ${d.id.slice(0, 8)}  ${d.title}`)
  }
  if (!dryRun && uploaded > 0) {
    console.log('\nNext: node --env-file=.env.local scripts/render-page-images.mjs')
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
