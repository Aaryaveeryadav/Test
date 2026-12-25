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
 *  B) --match-text — no ledger needed. CBSE papers print their identity on
 *     page 1 ("Series : 1GEFH SET~1", Q.P. Code "31/1/1", "contains 27
 *     printed pages"), and the (2)/(3) documents in the DB are NOT re-scans:
 *     they are different exam sessions that reuse the same set number
 *     (e.g. "Science (set 31-1-1) (2)" is actually a different year's paper,
 *     Series QQARR). So Mode B extracts the identity triple
 *     (series, QP variant, set number) from the first 3 pages of every PDF
 *     on disk and from the DB's document_pages, and matches on that triple.
 *     Page-1 word-Jaccard only verifies/tie-breaks within an identity group;
 *     textbook chapters (no printed identity) still match by Jaccard.
 *     Scanned PDFs (no text) fall back to filename set-code matching
 *     (e.g. "31-1-1 (2)_Science.pdf" → set 31-1-1, variant (2)) and are
 *     reported as MEDIUM — upload them only with --include-medium or a pin.
 *
 * Common usage:
 *   node --env-file=.env.local scripts/reupload-pdfs.mjs [--dry-run]
 *   node --env-file=.env.local scripts/reupload-pdfs.mjs --match-text [--dry-run] [--pdfs D:\path\to\pdfs]
 *   node --env-file=.env.local scripts/reupload-pdfs.mjs --match-text --dry-run --include-medium --pdfs D:\path
 *   node --env-file=.env.local scripts/reupload-pdfs.mjs --match-text --selftest   (no DB needed)
 *
 * Manual pins: --assign <file.pdf>=<docIdPrefix> (repeatable) overrides any match.
 *
 * After a successful run: node --env-file=.env.local scripts/render-page-images.mjs
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const matchText = argv.includes('--match-text')
const selftest = argv.includes('--selftest')
const includeMedium = argv.includes('--include-medium')
const pdfsIdx = argv.indexOf('--pdfs')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PDF_DIR = pdfsIdx >= 0 ? resolve(argv[pdfsIdx + 1]) : join(ROOT, 'content', 'pdfs')

// Manual pins for ambiguous matches: --assign "file.pdf=96b62096"
const assigns = []
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--assign' && argv[i + 1]) assigns.push(argv[i + 1])
}

let supabase = null
function initSupabase() {
  if (!URL_ || !KEY) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — run with: node --env-file=.env.local scripts/reupload-pdfs.mjs ...')
    process.exit(1)
  }
  supabase = createClient(URL_, KEY, { auth: { autoRefreshToken: false, persistSession: false } })
}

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

// ---------- text / identity utilities ----------

const norm = (s) => (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const wordSet = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 1))

function jaccard(a, b) {
  if (!a || !b || a.size === 0 || b.size === 0) return 0
  let inter = 0
  for (const w of a) if (b.has(w)) inter++
  return inter / (a.size + b.size - inter)
}

function pdfTextPages(pdfPath, pages = 3) {
  try {
    const out = execFileSync('pdftotext', ['-f', '1', '-l', String(pages), pdfPath, '-'], {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 60_000
    }).toString('utf8')
    return out.split('\f')
  } catch {
    return []
  }
}

const flat = (s) => (s ?? '').replace(/\r/g, '').replace(/\s+/g, ' ')

// Tokens that appear near "Series" but are not the series code itself.
const SERIES_STOP = new Set([
  'SET', 'SCIENCE', 'SCIECNE', 'ECNEICS', 'CODE', 'TIME', 'ALLOWED', 'HOUR', 'HOURS',
  'MAXIMUM', 'MARKS', 'ROLL', 'PRINTED', 'PAGES', 'QUESTION', 'PAPER', 'ANSWER', 'BOOK',
  'CANDIDATES', 'NAME', 'CLASS', 'SERIES', 'ENGLISH', 'HINDI', 'PUNJABI', 'URDU',
  'SAMPLE', 'CASE', 'STUDIES'
])

function extractSeries(flatText) {
  for (const m of flatText.matchAll(/series\s*[:\-]?\s*([\s\S]{0,42})/gi)) {
    const tokens = m[1].toUpperCase().split(/[^A-Z0-9#&]+/).filter(Boolean)
    for (const tk of tokens) {
      if (tk.length >= 4 && tk.length <= 7 && /^[A-Z0-9#&]+$/.test(tk) && !SERIES_STOP.has(tk)) return tk
    }
  }
  return null
}

function extractQpVariant(flatText) {
  // Q.P. Code printed as 31/x/y (asterisks/spaces vary): *31/1/1*, "31 /4/2", 31/S/1
  let m = flatText.match(/\b31\s*\/\s*([0-9CSB])\s*\/\s*[0-9]/i)
  if (m) return m[1].toUpperCase()
  // or embedded in the series line: "Series QQARR/1", "Series Z1XYW/4"
  m = flatText.match(/series\s*[:\-]?\s*[A-Z0-9#&]{4,7}\s*\/\s*([0-9CSB])\b/i)
  return m ? m[1].toUpperCase() : null
}

function extractSetn(flatText) {
  // "SET~1", "SET-1", "SET ~ 1", "SET~ 2"
  const m = flatText.match(/\bSET\s*[~\-_: ]*\s*([0-9])/i)
  return m ? m[1] : null
}

function extractIdentity(pagesText) {
  const f = flat(pagesText)
  const series = extractSeries(f)
  const qpVariant = extractQpVariant(f)
  const setn = extractSetn(f)
  if (!series) return null
  return { series, qpVariant, setn }
}

const identKey = (ident) => (ident ? `${ident.series}|${ident.qpVariant ?? '?'}` : null)

// "31-1-1 (2)_Science" → { setCode: '31-1-1', variant: 2 }
function parseFilenameSetCode(fileName) {
  const base = fileName.replace(/\.pdf$/i, '')
  const m = base.match(/(?<![0-9])31[\s._\-]*([0-9]|[SBC])[\s._\-]*([0-9])(?![0-9])/i)
  if (!m) return null
  const v = base.match(/\((\d+)\)/)
  return { setCode: `31-${m[1].toUpperCase()}-${m[2]}`, variant: v ? Number(v[1]) : null }
}

// "Science (set 31-1-1) (2)" → { setCode: '31-1-1', variant: 2 }
function parseTitleSetCode(title) {
  const m = (title ?? '').match(/set\s*31\s*[\s._\-]*([0-9]|[SBC])\s*[\s._\-]*([0-9])/i)
  if (!m) return null
  const v = (title ?? '').match(/\((\d+)\)\s*$/)
  return { setCode: `31-${m[1].toUpperCase()}-${m[2]}`, variant: v ? Number(v[1]) : null }
}

// Non-Science subject hint — same rules as reupload-chapters.mjs (PR #76). A hint
// means the file must NEVER be auto-matched to a doc (all docs in this app are
// Science), no matter how well its CBSE identity happens to collide: July-supp
// covers share the same "Series : #XXXXX" line across subjects, so an English
// L&L paper can extract the identical identity as a Science paper.
export function nonScienceSubjectHint(fileName) {
  const m = fileName.match(
    /(first[- ]?flight|footprints|english|communicative|(?<![a-z])eng(?![a-z])|mathematics|(?<![a-z])(maths|sst|hindi|urdu|punjabi|sanskrit)(?![a-z])|social[\s_-]*science)/i
  )
  return m ? m[1].toLowerCase() : null
}

// Path-level guard. A standalone "science" word anywhere in the path wins over a
// language hint (urdu/hindi/…), so Urdu-medium Science QPs ("47-4-1 Science Urdu
// version.pdf", "47_C_1 SCIENCE URDU.pdf") stay matchable. "social science" does
// NOT count as science.
function nonSciencePathHint(fullPath) {
  const sci = fullPath.match(/(social[\s_-]*)?science/i)
  if (sci && !sci[1]) return null // genuine "science" in path → Science file
  const hint = nonScienceSubjectHint(fullPath)
  if (!hint) return null
  return sci ? 'social science' : hint
}

// Doc-centric candidate selection, in strictness order:
//   1. identity   — series|qpVariant|setn all equal (setn required on both sides)
//   2. identity~  — series|qpVariant equal, setn missing on one side
//   3. filename   — filename set-code AND (2)/(3) variant equal to the title's
function pickCandidates(docIdent, docTitleInfo, recs) {
  const idKey = identKey(docIdent)
  if (idKey && docIdent.setn) {
    const c = recs.filter(
      (r) => r.ident && identKey(r.ident) === idKey && r.ident.setn === docIdent.setn
    )
    if (c.length) return { stage: 'identity', cands: c }
  }
  if (idKey) {
    const c = recs.filter(
      (r) =>
        r.ident &&
        identKey(r.ident) === idKey &&
        (r.ident.setn == null || docIdent.setn == null)
    )
    if (c.length) return { stage: 'identity~', cands: c }
  }
  if (docTitleInfo?.setCode) {
    const c = recs.filter(
      (r) =>
        r.fname?.setCode === docTitleInfo.setCode &&
        (r.fname?.variant ?? null) === (docTitleInfo.variant ?? null)
    )
    if (c.length) return { stage: 'filename', cands: c }
  }
  return { stage: null, cands: [] }
}

const fmtIdent = (ident) => (ident ? `${ident.series}${ident.qpVariant ? '/' + ident.qpVariant : ''}${ident.setn ? ' set' + ident.setn : ''}` : 'none')

// ---------- selftest (no DB, no files needed) ----------

function selftestRun() {
  const cases = [
    {
      name: '2025 Board cover',
      text: '*ECNEICS*\nSeries : 1GEFH SET~1\nQ.P. Code\nCandidates must write\n*31/1/1* 1 # [ P.T.O. ]',
      want: { series: '1GEFH', qpVariant: '1', setn: '1' }
    },
    {
      name: 'QQARR cover (series-slash qp, SET-1 first)',
      text: 'SET-1\n Series QQARR/1\nQ.P. Code\nRoll No.\nPlease check that this question paper contains 11 printed pages.\n31/1/1',
      want: { series: 'QQARR', qpVariant: '1', setn: '1' }
    },
    {
      name: 'wrapped series (LMNK2 on next line)',
      text: '    Series :  SET ~ 1\nLMNK2\n*SCIECNE*\n Q.P. Code\nSCIENCE\n*31/2/1*',
      want: { series: 'LMNK2', qpVariant: '2', setn: '1' }
    },
    {
      name: 'CRLF LN4MK cover',
      text: 'Series :  LN4MK     SET ~ 2\r\n . Q.P. Code\r\nRoll No.\r\nSCIENCE\r\nTime allowed : 3 hours Maximum Marks : 80\r\n31/4/2',
      want: { series: 'LN4MK', qpVariant: '4', setn: '2' }
    },
    {
      name: 'supplementary #CDBA 31/S/1',
      text: 'Series : #CDBA SET~1\nQ.P. Code\n31/S/1',
      want: { series: '#CDBA', qpVariant: 'S', setn: '1' }
    },
    {
      name: 'E2 May 2026 E7FDG',
      text: 'Series : E7FDG SET~1\nQ.P. Code\n31/7/1',
      want: { series: 'E7FDG', qpVariant: '7', setn: '1' }
    },
    {
      name: 'non-CBSE text → no identity',
      text: 'Chapter 1 Chemical Reactions and Equations\nIn this chapter we will learn about chemical equations.',
      want: null
    }
  ]
  let fails = 0
  for (const c of cases) {
    const got = extractIdentity(c.text)
    const ok = c.want === null ? got === null : got && got.series === c.want.series && got.qpVariant === c.want.qpVariant && got.setn === c.want.setn
    if (!ok) {
      fails++
      console.log(`  ✗ ${c.name}: got ${JSON.stringify(got)}, want ${JSON.stringify(c.want)}`)
    } else console.log(`  ✓ ${c.name}`)
  }

  const fnCases = [
    ['31-1-1 (2)_Science.pdf', { setCode: '31-1-1', variant: 2 }],
    ['31-7-1_Science_E2 May 2026.pdf', { setCode: '31-7-1', variant: null }],
    ['31-S-1_SCIENCE.pdf', { setCode: '31-S-1', variant: null }],
    ['31_5_3.pdf', { setCode: '31-5-3', variant: null }],
    ['41-2-1_Punjabi.pdf', null],
    ['jana-some-other-file.pdf', null]
  ]
  for (const [f, want] of fnCases) {
    const got = parseFilenameSetCode(f)
    const ok = JSON.stringify(got) === JSON.stringify(want)
    if (!ok) {
      fails++
      console.log(`  ✗ filename "${f}": got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`)
    } else console.log(`  ✓ filename "${f}"`)
  }

  const titleCases = [
    ['Science (set 31-1-1) (2)', { setCode: '31-1-1', variant: 2 }],
    ['SCIENCE (set 31-S-1)', { setCode: '31-S-1', variant: null }],
    ['Science E2 May 2026 (set 31-7-3)', { setCode: '31-7-3', variant: null }],
    ['Scince (set 31-S-3)', { setCode: '31-S-3', variant: null }]
  ]
  for (const [t, want] of titleCases) {
    const got = parseTitleSetCode(t)
    const ok = JSON.stringify(got) === JSON.stringify(want)
    if (!ok) {
      fails++
      console.log(`  ✗ title "${t}": got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`)
    } else console.log(`  ✓ title "${t}"`)
  }

  // staged matching: identity must beat filename, and a same-set different-session file must NOT win
  const docIdent = { series: 'QQARR', qpVariant: '1', setn: '1' }
  const recs = [
    { path: 'a', ident: { series: '1GEFH', qpVariant: '1', setn: '1' }, fname: { setCode: '31-1-1', variant: 2 } },
    { path: 'b', ident: { series: 'QQARR', qpVariant: '1', setn: '1' }, fname: { setCode: '31-1-1', variant: 99 } },
    { path: 'c', ident: null, fname: { setCode: '31-1-1', variant: 2 } }
  ]
  const pick = pickCandidates(docIdent, { setCode: '31-1-1', variant: 2 }, recs)
  const okPick = pick.stage === 'identity' && pick.cands.length === 1 && pick.cands[0].path === 'b'
  if (!okPick) {
    fails++
    console.log(`  ✗ pickCandidates identity stage: got ${JSON.stringify(pick.cands.map((c) => c.path))} stage=${pick.stage}`)
  } else console.log('  ✓ pickCandidates prefers identity over filename')

  const pick2 = pickCandidates({ series: '1GEFH', qpVariant: '1', setn: '1' }, null, recs)
  const okPick2 = pick2.stage === 'identity' && pick2.cands.length === 1 && pick2.cands[0].path === 'a'
  if (!okPick2) {
    fails++
    console.log(`  ✗ pickCandidates primary set: got ${JSON.stringify(pick2.cands.map((c) => c.path))} stage=${pick2.stage}`)
  } else console.log('  ✓ pickCandidates matches primary set by identity')

  // subject guard: non-Science files must be flagged, Urdu-medium Science must not
  const hintCases = [
    ['CLASS 10\\English\\ENGLISH_L&L (1)\\2-S-3 English L&L.pdf', 'english'],
    ['CLASS 10\\english\\First Flight Reader.pdf', 'english'],
    ['X\\Hindi\\Course A.pdf', 'hindi'],
    ['X\\Mathematics\\31-M-1.pdf', 'mathematics'],
    ['X\\Social Science\\31-S-1 SCIENCE.pdf', 'social science'],
    ['CLASS 10\\Science\\SCIENCE (6)\\SCIENCE\\47-4-1 Science Urdu version.pdf', null],
    ['CLASS 10\\Science\\Science (5)\\Science\\47_C_1 SCIENCE URDU.pdf', null],
    ['CLASS 10\\Science\\ScienceX.pdf', null],
    ['CLASS 10\\Science\\English\\ncert-books-class-10-science-chapter-1.pdf', null],
    ['CLASS 10\\Science\\Science_SecP1_2026-27.pdf', null],
    ['CLASS 10\\Science\\SCIENCE (3)\\31-S-1 SCIENCE.pdf', null]
  ]
  let hintFails = 0
  for (const [p, want] of hintCases) {
    const got = nonSciencePathHint(p)
    if (got !== want) {
      hintFails++
      console.log(`  ✗ nonSciencePathHint("${p}"): got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`)
    }
  }
  if (hintFails) fails += hintFails
  else console.log(`  ✓ nonSciencePathHint: ${hintCases.length}/${hintCases.length} path cases correct`)

  console.log(fails === 0 ? '\nselftest: ALL PASS' : `\nselftest: ${fails} FAILURE(S)`)
  process.exit(fails === 0 ? 0 : 1)
}

// ---------- Mode B: match by identity ----------

const STATUS_ORDER = { CONFIDENT: 0, HIGH: 1, MEDIUM: 2, CHECK: 3, AMBIGUOUS: 4, 'NO MATCH': 5 }
// CONFIDENT/HIGH upload by default; MEDIUM (filename-only match) and CHECK
// (weak Jaccard) need --include-medium; AMBIGUOUS/NO MATCH never auto-upload.
const UPLOADABLE = new Set(includeMedium ? ['CONFIDENT', 'HIGH', 'MEDIUM', 'CHECK'] : ['CONFIDENT', 'HIGH'])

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

  console.log(`PDFs      : ${pdfs.length} under ${relative(process.cwd(), PDF_DIR) || PDF_DIR}`)
  console.log('Matching  : CBSE identity (series | QP variant | set no.) from pages 1-3;')
  console.log('            page-1 Jaccard verifies; chapters fall back to Jaccard\n')

  // ---- read DB docs + their pages 1-3 ----
  const docs = await loadDocs()
  const { data: pages, error } = await supabase
    .from('document_pages')
    .select('document_id, page_number, content')
    .in('page_number', [1, 2, 3])
  if (error) throw error
  const byDoc = new Map()
  for (const p of pages ?? []) {
    const cur = byDoc.get(p.document_id) ?? { 1: '', 2: '', 3: '' }
    cur[p.page_number] = p.content ?? ''
    byDoc.set(p.document_id, cur)
  }

  const docInfo = new Map()
  for (const d of docs) {
    const pg = byDoc.get(d.id) ?? { 1: '', 2: '', 3: '' }
    const ident = extractIdentity(`${pg[1]}\n${pg[2]}\n${pg[3]}`)
    docInfo.set(d.id, {
      doc: d,
      ident,
      set1: wordSet(pg[1]),
      set12: wordSet(`${pg[1]}\n${pg[2]}`),
      titleInfo: parseTitleSetCode(d.title)
    })
  }
  const noIdentity = [...docInfo.values()].filter((i) => !i.ident && i.titleInfo)
  if (noIdentity.length) {
    console.log(`Docs whose title has a set code but whose pages yield no CBSE identity: ${noIdentity.length}`)
    for (const i of noIdentity) console.log(`  ${i.doc.id.slice(0, 8)} "${i.doc.title}" — will fall back to title/filename matching`)
    console.log('')
  }

  // ---- read disk PDFs ----
  const recs = []
  for (const path of pdfs) {
    const parts = pdfTextPages(path, 3)
    const text = parts.join('\n')
    const words = wordSet(text).size
    recs.push({
      path,
      rel: relative(PDF_DIR, path),
      words,
      ident: words >= 20 ? extractIdentity(text) : null,
      set1: wordSet(parts[0] ?? ''),
      set12: wordSet(`${parts[0] ?? ''}\n${parts[1] ?? ''}`),
      fname: parseFilenameSetCode(basename(path)),
      nonScience: nonSciencePathHint(path)
    })
  }
  // Non-Science files never enter candidate matching (manual --assign pins still
  // resolve against the full recs list — a deliberate pin overrides the guard).
  const matchable = recs.filter((r) => !r.nonScience)
  const skippedSubject = recs.filter((r) => r.nonScience)

  // duplicate-identity sanity check on the DB side
  const seen = new Map()
  for (const [, info] of docInfo) {
    if (!info.ident) continue
    const key = `${identKey(info.ident)}|${info.ident.setn}`
    if (seen.has(key)) console.error(`  (warn) two DB docs share identity ${key}: ${seen.get(key)} and ${info.doc.id.slice(0, 8)}`)
    else seen.set(key, info.doc.id.slice(0, 8))
  }

  // ---- per-doc selection ----
  const chosen = new Map() // docId → { rec, stage, j, nCands, status }
  const claimed = new Map() // rec.path → docId
  const pyqFirst = [...docInfo.values()].sort((a, b) => (a.ident ? 0 : 1) - (b.ident ? 0 : 1))

  for (const info of pyqFirst) {
    const d = info.doc
    let stage = null
    let cands = []
    if (info.ident) {
      const pick = pickCandidates(info.ident, info.titleInfo, matchable)
      stage = pick.stage
      cands = pick.cands
    } else {
      // textbook chapter / sample paper — old Jaccard behaviour on pages 1-2
      const scored = matchable
        .map((r) => ({ r, j: jaccard(info.set12, r.set12) }))
        .sort((a, b) => b.j - a.j)
      const best = scored[0]
      const runner = scored[1]
      if (best && (best.j >= 0.98 || (best.j >= 0.7 && best.j >= 1.15 * (runner?.j ?? 0)))) {
        chosen.set(d.id, { rec: best.r, stage: 'jaccard', j: best.j, nCands: 1, status: 'CONFIDENT' })
        claimed.set(best.r.path, d.id)
      } else if (best && best.j >= 0.5) {
        chosen.set(d.id, { rec: best.r, stage: 'jaccard', j: best.j, nCands: scored.filter((s) => s.j >= 0.5).length, status: 'CHECK', note: `best ${(best.j * 100).toFixed(0)}% (runner-up ${(runner?.j ?? 0).toFixed(2)})` })
      }
      continue
    }

    if (!stage) {
      chosen.set(d.id, { rec: null, stage: null, j: 0, nCands: 0, status: 'NO MATCH' })
      continue
    }
    for (const c of cands) c.j = jaccard(info.set1, c.set1)
    cands.sort((a, b) => b.j - a.j || b.words - a.words)
    const best = cands[0]
    let status
    if (stage === 'filename') status = cands.length === 1 ? 'MEDIUM' : 'AMBIGUOUS'
    else if (best.j >= 0.5) status = 'CONFIDENT'
    else if (best.j >= 0.2) status = 'HIGH'
    else status = cands.length > 1 ? 'AMBIGUOUS' : 'CHECK'
    const takeover = claimed.get(best.path)
    if (takeover) {
      chosen.set(d.id, { rec: best, stage, j: best.j, nCands: cands.length, status: 'NO MATCH', note: `file already claimed by doc ${takeover.slice(0, 8)}` })
      continue
    }
    chosen.set(d.id, { rec: best, stage, j: best.j, nCands: cands.length, status })
    claimed.set(best.path, d.id)
  }

  // ---- manual pins override ----
  for (const pin of assigns) {
    const eq = pin.lastIndexOf('=')
    if (eq < 0) {
      console.error(`(--assign "${pin}" ignored — expected <file.pdf>=<docIdPrefix>)`)
      continue
    }
    const filePart = pin.slice(0, eq).trim().toLowerCase()
    const docPart = pin.slice(eq + 1).trim()
    const rec = recs.find((r) => r.path.toLowerCase().endsWith(filePart) || r.rel.toLowerCase().replace(/\\/g, '/').endsWith(filePart.replace(/\\/g, '/')))
    const info = [...docInfo.values()].find((i) => i.doc.id.startsWith(docPart))
    if (!rec) console.error(`(--assign "${pin}" ignored — PDF "${filePart}" not found in folder)`)
    else if (!info) console.error(`(--assign "${pin}" ignored — no document id starts with "${docPart}")`)
    else {
      const prevClaim = claimed.get(rec.path)
      if (prevClaim && prevClaim !== info.doc.id) chosen.set(prevClaim, { ...chosen.get(prevClaim), rec: null, status: 'NO MATCH', note: `file re-pinned to ${info.doc.id.slice(0, 8)}` })
      chosen.set(info.doc.id, { rec, stage: 'pin', j: jaccard(info.set1, rec.set1), nCands: 1, status: 'CONFIDENT', pinned: true })
      claimed.set(rec.path, info.doc.id)
    }
  }

  // ---- report + upload ----
  let uploaded = 0
  const order = (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
  const results = [...chosen.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => order(a, b))

  for (const { id, rec, stage, j, nCands, status, note, pinned } of results) {
    const info = docInfo.get(id)
    const d = info.doc
    const identStr = fmtIdent(info.ident) || (info.titleInfo ? `title ${info.titleInfo.setCode}${info.titleInfo.variant ? ' (' + info.titleInfo.variant + ')' : ''}` : d.title)
    if (!rec) {
      console.log(`  ! ${d.id.slice(0, 8)} "${d.title}" [${identStr}] — ${status}${note ? ` — ${note}` : ''}`)
      continue
    }
    const pct = (j * 100).toFixed(0)
    if (!UPLOADABLE.has(status) && !pinned) {
      console.log(`  ~ ${d.id.slice(0, 8)} "${d.title}" [${identStr}] — ${status}: ${nCands} candidate(s), best ${rec.rel} at ${pct}%${note ? ` — ${note}` : ''} — pin with --assign if you know the right one`)
      continue
    }
    if (dryRun) {
      console.log(`  ✓ ${d.id.slice(0, 8)} "${d.title}" [${identStr}] ← ${rec.rel} (${stage}, page-1 ${pct}%, ${pinned ? 'pinned' : status}) — would upload`)
      uploaded++
      continue
    }
    const up = await uploadPdf(d, rec.path)
    if (!up.ok) {
      console.error(`  ✗ ${d.id.slice(0, 8)} ← ${rec.rel}: ${up.err}`)
      continue
    }
    uploaded++
    console.log(`  ✓ ${d.id.slice(0, 8)} "${d.title}" ← ${rec.rel} (${stage}, page-1 ${pct}%, ${pinned ? 'pinned' : status}; ${(up.size / 1024 / 1024).toFixed(1)} MB)`)
  }

  // files the subject guard refused to match
  if (skippedSubject.length) {
    console.log(`\nSkipped non-Science PDFs (subject hint in name/path — never matched): ${skippedSubject.length}`)
    for (const r of skippedSubject.slice(0, 12)) console.log(`  ${r.rel} — hint: ${r.nonScience}`)
    if (skippedSubject.length > 12) console.log(`  … and ${skippedSubject.length - 12} more`)
  }

  // unclaimed CBSE-looking PDFs (may be alternates / scans worth pinning)
  const unclaimedCbse = matchable.filter((r) => r.fname?.setCode && !claimed.has(r.path))
  if (unclaimedCbse.length) {
    console.log(`\nUnclaimed CBSE-looking PDFs (set-code in filename, not matched to a doc): ${unclaimedCbse.length}`)
    for (const r of unclaimedCbse.slice(0, 40)) {
      console.log(`  ${r.rel} — ${r.fname.setCode}${r.fname.variant ? ' (' + r.fname.variant + ')' : ''}, identity ${fmtIdent(r.ident)}, ${r.words} words`)
    }
    if (unclaimedCbse.length > 40) console.log(`  … and ${unclaimedCbse.length - 40} more`)
  }

  const stillMissing = [...docInfo.values()].filter((i) => {
    const c = chosen.get(i.doc.id)
    return !c || !c.rec
  })
  console.log(`\n=== Result: ${dryRun ? 'would upload' : 'uploaded'} ${uploaded} of ${docs.length} documents; ${docs.length - stillMissing.length} now have a PDF`)
  if (stillMissing.length) {
    console.log(`Documents still missing a source PDF: ${stillMissing.length}`)
    for (const i of stillMissing) {
      const c = chosen.get(i.doc.id)
      const t = i.titleInfo
      console.log(`  ${i.doc.id.slice(0, 8)} "${i.doc.title}" — identity ${fmtIdent(i.ident)}${t ? `, title ${t.setCode}${t.variant ? ' (' + t.variant + ')' : ''}` : ''}${c?.note ? ` — ${c.note}` : ''}`)
    }
    console.log('Hunt for the missing papers by their printed "Series : XXXXX SET~N" line, re-add them to the folder, and re-run (idempotent).')
    console.log('Scanned copies without text can be pinned manually: --assign "31-4-2 (2)_Science.pdf=e718008a".')
    console.log('Docs that stay PDF-less degrade gracefully — no page images, figure rows stay archived.')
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
  if (selftest) return selftestRun()
  initSupabase()
  if (matchText) await matchByText()
  else await restoreFromLedger()
}

// Pure helpers are exported so tests / harnesses can import them; main() only
// runs when this file is the entry point.
export { extractIdentity, parseFilenameSetCode, parseTitleSetCode, pickCandidates, extractSeries, extractQpVariant, extractSetn }

const invokedDirectly = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (invokedDirectly) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
