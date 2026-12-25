#!/usr/bin/env node
/**
 * Restore the textbook chapter PDFs into the (wiped) `documents` storage
 * bucket — the DB rows, pages, chunks and embeddings are all intact; only
 * the uploaded PDF bytes are missing, which blocks rendering / downloads /
 * page images (and therefore keeps figure-flagged PYQs archived).
 *
 * Filenames must carry the chapter number: any of
 *   ncert-books-class-10-science-chapter-5.pdf
 *   ncert_class_10_science_chapter_4_compressed.pdf
 *   ch9-light.pdf
 * works (regex: chapter / ch + number, case-insensitive).
 *
 * Safety: the PDF's page count must equal the DB `documents.page_count`
 * (all 13 verified 2026-12-24). A mismatch is reported and SKIPPED unless
 * you pass --force — never force a different edition in blind.
 *
 * Usage (user machine):
 *   node --env-file=.env.local scripts/reupload-chapters.mjs --dry-run --pdfs <dir>
 *   node --env-file=.env.local scripts/reupload-chapters.mjs --pdfs <dir>
 *   node --env-file=.env.local scripts/reupload-chapters.mjs --selftest
 *
 * After a successful run:
 *   node --env-file=.env.local scripts/render-page-images.mjs   (page images → unlocks figure PYQs)
 *   node --env-file=.env.local scripts/verify-content.mjs       (full-chain audit)
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const force = argv.includes('--force')
const selftest = argv.includes('--selftest')
const pdfsIdx = argv.indexOf('--pdfs')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PDF_DIR = pdfsIdx >= 0 ? resolve(argv[pdfsIdx + 1]) : join(ROOT, 'content', 'pdfs')

export function chapterNoFromFilename(fileName) {
  const m = fileName.match(/(?:chapter|ch)[\s._-]*(\d{1,2})/i)
  if (m) {
    const n = Number(m[1])
    if (n >= 1 && n <= 99) return n
  }
  return null
}

/**
 * Chapter PDFs of OTHER subjects (First Flight, Footprints Without Feet,
 * Maths, SST…) also carry "chapter-N" in the name. Never let them map onto
 * Science chapters by number alone — the page-count guard would catch most,
 * but the report should say WHY the file was skipped.
 */
export function nonScienceSubjectHint(fileName) {
  const m = fileName.match(
    /(first[- ]?flight|footprints|english|communicative|(?<![a-z])eng(?![a-z])|mathematics|(?<![a-z])(maths|sst|hindi|urdu|punjabi|sanskrit)(?![a-z])|social[\s_-]*science)/i
  )
  return m ? m[1].toLowerCase() : null
}

export async function pdfPageCount(pdfPath) {
  const mod = await import('pdf-parse')
  const pdfParse = mod.default ?? mod
  const buf = readFileSync(pdfPath)
  return (await pdfParse(buf)).numpages
}

let supabase = null
function initSupabase() {
  const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!URL_ || !KEY) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/reupload-chapters.mjs ...')
    process.exit(1)
  }
  supabase = createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } })
}

function walkPdfs(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith('.')) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walkPdfs(full))
    else if (entry.toLowerCase().endsWith('.pdf')) out.push(full)
  }
  return out
}

function selftestRun() {
  const cases = [
    ['ncert-books-class-10-science-chapter-1.pdf', 1],
    ['ncert_class_10_science_chapter_4_compressed.pdf', 4],
    ['ch9-light.pdf', 9],
    ['Science CH12 magnetic.pdf', 12],
    ['chapter13 Our Environment.pdf', 13],
    ['Science_SecP1_2026-27.pdf', null],
    ['31-1-1_Science.pdf', null]
  ]
  let fails = 0
  for (const [f, want] of cases) {
    const got = chapterNoFromFilename(f)
    if (got !== want) {
      fails++
      console.log(`  ✗ "${f}": got ${got}, want ${want}`)
    } else console.log(`  ✓ "${f}" → ${got}`)
  }
  const hintCases = [
    ['ncert-books-class-10-english-first-flight-chapter-1.pdf', 'english'],
    ['ncert-books-class-10-english-footprints-without-feet-chapter-2.pdf', 'english'],
    ['2-1-1_English Language and Literature.pdf', 'english'],
    ['1_eng_communicative.pdf', 'eng'],
    ['10-Maths_2023.pdf', 'maths'],
    ['Social_Science_2-1-1.pdf', 'social_science'],
    ['ncert-books-class-10-science-chapter-1.pdf', null],
    ['ncert_class_10_science_chapter_4_compressed.pdf', null],
    ['31-1-1_Science.pdf', null]
  ]
  for (const [f, want] of hintCases) {
    const got = nonScienceSubjectHint(f)
    if (got !== want) {
      fails++
      console.log(`  ✗ hint "${f}": got ${got}, want ${want}`)
    } else console.log(`  ✓ hint "${f}" → ${got}`)
  }

  console.log(fails === 0 ? 'selftest: ALL PASS' : `selftest: ${fails} FAILURE(S)`)
  process.exit(fails === 0 ? 0 : 1)
}

async function main() {
  if (selftest) return selftestRun()
  initSupabase()
  if (!existsSync(PDF_DIR)) {
    console.error(`PDF folder not found: ${PDF_DIR} — pass --pdfs <folder with the chapter PDFs>`)
    process.exit(1)
  }

  const [{ data: docs, error: docsErr }, { data: chapters, error: chErr }] = await Promise.all([
    supabase.from('documents').select('id, title, storage_path, page_count, chapter_id').eq('kind', 'textbook'),
    supabase.from('chapters').select('id, number')
  ])
  if (docsErr) throw docsErr
  if (chErr) throw chErr

  const chNumber = new Map((chapters ?? []).map((c) => [c.id, c.number]))
  const byChapter = new Map()
  for (const d of docs ?? []) {
    const n = d.chapter_id ? chNumber.get(d.chapter_id) : null
    if (n != null) byChapter.set(n, d)
  }

  const pdfs = walkPdfs(PDF_DIR)
  console.log(`PDFs      : ${pdfs.length} under ${relative(process.cwd(), PDF_DIR) || PDF_DIR}`)
  console.log(`Chapters  : ${byChapter.size} textbook documents in DB\n`)

  let uploaded = 0
  let skipped = 0
  const seen = new Map()
  for (const path of pdfs) {
    const notScience = nonScienceSubjectHint(basename(path))
    if (notScience) {
      console.log(`  · ${basename(path)} — not a Science chapter (filename says "${notScience}") — skipped`)
      skipped++
      continue
    }
    const n = chapterNoFromFilename(basename(path))
    if (n == null || !byChapter.has(n)) {
      console.log(`  · ${basename(path)} — no matching chapter document${n ? ` (chapter ${n} not in DB)` : ''} — skipped`)
      skipped++
      continue
    }
    const doc = byChapter.get(n)
    if (seen.has(doc.id)) {
      console.log(`  · ${basename(path)} — chapter ${n} already covered by ${basename(seen.get(doc.id))} — skipped`)
      skipped++
      continue
    }
    const pc = await pdfPageCount(path)
    if (pc !== doc.page_count && !force) {
      console.log(`  ~ ${basename(path)} — page count ${pc} ≠ DB ${doc.page_count} for "${doc.title}" — SKIPPED (different edition? use --force only if you are sure)`)
      skipped++
      continue
    }
    if (pc !== doc.page_count && force) {
      console.log(`  ! ${basename(path)} — FORCED upload with page count ${pc} ≠ DB ${doc.page_count}`)
    }
    seen.set(doc.id, basename(path))
    if (dryRun) {
      console.log(`  ✓ ch${n} ${basename(path)} → ${doc.id.slice(0, 8)} "${doc.title}" (${pc} pages) — would upload`)
      uploaded++
      continue
    }
    const { error: upErr } = await supabase.storage
      .from('documents')
      .upload(doc.storage_path, readFileSync(path), { contentType: 'application/pdf', upsert: true })
    if (upErr) {
      console.error(`  ✗ ch${n} ${basename(path)} → ${doc.storage_path}: ${upErr.message}`)
      continue
    }
    uploaded++
    console.log(`  ✓ ch${n} ${basename(path)} → ${doc.id.slice(0, 8)} "${doc.title}" (${pc} pages)`)
  }

  const missing = [...byChapter.entries()].filter(([n, d]) => !seen.has(d.id)).map(([n, d]) => `  ch${n} ${d.id.slice(0, 8)} "${d.title}"`)
  console.log(`\n=== Result: ${dryRun ? 'would upload' : 'uploaded'} ${uploaded}, skipped ${skipped}; ${byChapter.size - missing.length}/${byChapter.size} chapters have a PDF`)
  if (missing.length) {
    console.log(`Chapters still missing a PDF:`)
    console.log(missing.join('\n'))
  }
  if (!dryRun && uploaded > 0) {
    console.log('\nNext: node --env-file=.env.local scripts/render-page-images.mjs')
    console.log('Then: node --env-file=.env.local scripts/verify-content.mjs')
  } else if (dryRun) {
    console.log('\nDRY RUN — nothing written. Re-run without --dry-run to upload.')
  }
}

const invokedDirectly = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (invokedDirectly) main().catch((e) => { console.error(e); process.exit(1) })
