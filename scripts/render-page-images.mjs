#!/usr/bin/env node
/**
 * Render page images for indexed documents — the visual half of the corpus.
 *
 * WHY: text extraction loses every diagram, figure and graph. This script
 * renders each document's pages to JPEGs (poppler `pdftoppm`), uploads them
 * to the private `page-images` storage bucket and records the path in
 * `document_pages.image_path`. The app then serves them through the
 * authenticated /api/page-image route (tutor citations "view page N", master
 * document viewer), and `insert-pyqs --activate-figures` can re-activate the
 * figure-archived PYQ rows once their pages are imaged.
 *
 * Requirements (one-time, on this machine):
 *   • Poppler's pdftoppm on PATH:
 *       Windows : winget install --id=oschwartz10612.Poppler     (or: choco install poppler / scoop install poppler)
 *       macOS   : brew install poppler
 *       Linux   : sudo apt install poppler-utils
 *   • .env.local with NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 *
 * Usage:
 *   node --env-file=.env.local scripts/render-page-images.mjs [--dry-run] [--force] [--dpi 150] [--only <docIdPrefix> ...]
 *
 * Idempotent: pages that already have image_path are skipped unless --force.
 * Storage estimate at 150 dpi / q80: ~150-250 KB per page (~500 MB for the
 * full 71-document corpus) — fits the Supabase free tier.
 */

import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const force = argv.includes('--force')
const onlyIdx = argv.indexOf('--only')
const only = onlyIdx >= 0 ? argv.slice(onlyIdx + 1).filter((a) => !a.startsWith('--')) : []
const dpiIdx = argv.indexOf('--dpi')
const DPI = dpiIdx >= 0 && /^\d+$/.test(argv[dpiIdx + 1] ?? '') ? Number(argv[dpiIdx + 1]) : 150
const JPEG_Q = 80

if (!URL_ || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/render-page-images.mjs ...')
  process.exit(1)
}

function havePdftoppm() {
  try {
    execFileSync('pdftoppm', ['-v'], { stdio: 'ignore' })
    return true
  } catch (e) {
    if (e.code === 'ENOENT') return false
    return true // found but errored on -v — treat as present
  }
}

const supabase = createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } })

async function main() {
  if (!havePdftoppm()) {
    console.error('pdftoppm not found on PATH. Install Poppler first:')
    console.error('  Windows : winget install --id=oschwartz10612.Poppler   (then open a NEW terminal)')
    console.error('  macOS   : brew install poppler')
    console.error('  Linux   : sudo apt install poppler-utils')
    process.exit(1)
  }

  const { data: docs, error: docErr } = await supabase
    .from('documents')
    .select('id, title, storage_path, page_count, status')
    .eq('status', 'indexed')
    .order('created_at')
  if (docErr) throw docErr
  const targets = docs
    .filter((d) => d.storage_path)
    .filter((d) => only.length === 0 || only.some((p) => d.id.startsWith(p)))
  if (targets.length === 0) {
    console.error('No indexed documents with a storage_path matched. (--only prefixes:', only.join(', ') || 'none', ')')
    process.exit(1)
  }

  const { data: pages, error: pgErr } = await supabase
    .from('document_pages')
    .select('id, document_id, page_number, image_path')
    .order('page_number')
  if (pgErr) throw pgErr
  const pagesByDoc = new Map()
  for (const p of pages ?? []) {
    if (!pagesByDoc.has(p.document_id)) pagesByDoc.set(p.document_id, [])
    pagesByDoc.get(p.document_id).push(p)
  }

  let totalTodo = 0
  const plan = []
  for (const d of targets) {
    const docPages = (pagesByDoc.get(d.id) ?? []).filter((p) => force || !p.image_path)
    if (docPages.length === 0) continue
    plan.push({ doc: d, pages: docPages })
    totalTodo += docPages.length
  }

  console.log(`Documents matched : ${targets.length}`)
  console.log(`Pages to render   : ${totalTodo} (${force ? 'FORCE — re-rendering existing' : 'skipping pages that already have an image'})`)
  console.log(`Renderer          : pdftoppm @ ${DPI} dpi, JPEG q${JPEG_Q}\n`)
  if (dryRun) {
    for (const { doc, pages: ps } of plan) {
      console.log(`  ${doc.id.slice(0, 8)}  ${String(ps.length).padStart(3)} pages  ${doc.title}`)
    }
    console.log('\nDRY RUN — nothing written.')
    return
  }

  const work = mkdtempSync(join(tmpdir(), 'pageimg-'))
  let donePages = 0
  let failedDocs = 0
  try {
    for (const { doc, pages: ps } of plan) {
      const short = doc.id.slice(0, 8)
      process.stdout.write(`${short} ${doc.title} — downloading PDF… `)
      const { data: blob, error: dlErr } = await supabase.storage.from('documents').download(doc.storage_path)
      if (dlErr || !blob) {
        console.log(`DOWNLOAD FAILED (${dlErr?.message ?? 'no body'}) — skipped`)
        failedDocs++
        continue
      }
      const pdfPath = join(work, `${short}.pdf`)
      const outPrefix = join(work, short)
      rmSync(pdfPath, { force: true })
      writeFileSync(pdfPath, Buffer.from(await blob.arrayBuffer()))

      let pageMax = Math.max(...ps.map((p) => p.page_number))
      try {
        // Render the whole span once (pdftoppm is far faster per-page in batch).
        execFileSync('pdftoppm', ['-jpeg', '-jpegopt', `quality=${JPEG_Q}`, '-r', String(DPI), '-f', '1', '-l', String(pageMax), pdfPath, outPrefix], { stdio: 'ignore' })
      } catch (e) {
        console.log(`RENDER FAILED (${e.message}) — skipped`)
        failedDocs++
        continue
      }
      const rendered = readdirSync(work)
        .filter((f) => f.startsWith(short) && f.endsWith('.jpg'))
        .map((f) => ({ file: join(work, f), page: parseInt(f.slice(short.length + 1), 10) }))
        .filter((r) => Number.isFinite(r.page))

      let ok = 0
      for (const p of ps) {
        const r = rendered.find((x) => x.page === p.page_number)
        if (!r) {
          console.warn(`  page ${p.page_number}: not rendered (page count mismatch?) — skipped`)
          continue
        }
        const path = `${doc.id}/p${String(p.page_number).padStart(4, '0')}.jpg`
        const { error: upErr } = await supabase.storage
          .from('page-images')
          .upload(path, readFileSync(r.file), { contentType: 'image/jpeg', upsert: true })
        if (upErr) {
          console.warn(`  page ${p.page_number}: upload failed (${upErr.message})`)
          continue
        }
        const { error: dbErr } = await supabase
          .from('document_pages')
          .update({ image_path: path })
          .eq('id', p.id)
        if (dbErr) {
          console.warn(`  page ${p.page_number}: db update failed (${dbErr.message})`)
          continue
        }
        ok++
        donePages++
        process.stdout.write(`\r${short} ${doc.title} — ${ok}/${ps.length} pages`)
      }
      console.log(`\r${short} ${doc.title} — ${ok}/${ps.length} pages done${ok < ps.length ? ' (partial)' : ''}`)
      for (const r of rendered) rmSync(r.file, { force: true })
      rmSync(pdfPath, { force: true })
    }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }

  console.log(`\nDone. ${donePages} page images uploaded${failedDocs ? `, ${failedDocs} document(s) failed` : ''}.`)
  if (failedDocs > 0) {
    console.log('(Hint: "Object not found" on many documents means the `documents` storage bucket lost its PDFs —')
    console.log(' restore them from your ingest ledger with: node --env-file=.env.local scripts/reupload-pdfs.mjs)')
  }
  if (donePages > 0) {
    console.log('Next: run insert-pyqs with --activate-figures (with Ollama up) to re-activate')
    console.log('the figure-archived PYQ rows whose diagrams are now visible on their page images.')
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
