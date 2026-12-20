#!/usr/bin/env node
/**
 * Bulk local PDF ingest for Sahayak.
 *
 * Registers PDFs from content/pdfs/ as documents in the platform — the same
 * rows the site uploader creates (bucket 'documents', status 'uploaded'),
 * so the normal master → Books & documents → Extract → Approve & index flow
 * works on them unchanged. THE SCRIPT NEVER APPROVES ANYTHING: approval
 * stays a human step, and only approved material is ever citable.
 *
 * Folder convention (everything optional except the PDF itself — messy
 * real-world trees work: "CLASS 10" with spaces, variant duplicate folders,
 * book-name subfolders, PYQ folders):
 *
 *   content/pdfs/
 *     CLASS 10/                ← grade hint ("CLASS 10"/"class-10"/"10")
 *       Science/               ← subject hint (aliases OK: Maths, S Science…)
 *         ch3-light.pdf        ← "ch3"/"chapter-3"/leading "1_" pins chapter
 *       English/               ← nested subfolders are walked; the deepest
 *         English_L&L/            segment matching a subject wins
 *           first flight/1_x.pdf
 *       test papers all subject/   ← "test papers"/"pyq"/"question papers" ⇒
 *         eng-2023.pdf               kind=pyq
 *
 *   kind defaults to 'textbook'. Unmatched/ambiguous files are REPORTED and
 *   skipped — nothing is guessed into the wrong subject.
 *
 * Usage (on a machine that can reach Supabase — your PC, not a CI box):
 *   node --env-file=.env.local scripts/ingest-local.mjs --parse-only   # plan only, no DB writes
 *   node --env-file=.env.local scripts/ingest-local.mjs                # upload + register
 *   node --env-file=.env.local scripts/ingest-local.mjs --extract      # also extract page text (pdf-parse)
 *
 * .env.local needs:
 *   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=<service key — never commit or paste it anywhere>
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative, extname, basename } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'

const ROOT = process.cwd()
const PDF_DIR = join(ROOT, 'content', 'pdfs')
const LEDGER = join(PDF_DIR, '.ingested.json')
const HASHES = join(PDF_DIR, '.hashes.json')
const KINDS = ['textbook', 'syllabus', 'teacher_notes', 'pyq', 'other']
const FOLDER_KINDS = { pyq: 'pyq', notes: 'teacher_notes', syllabus: 'syllabus' }
const MAX_BYTES = Number(process.env.MAX_UPLOAD_MB || 25) * 1024 * 1024
const MAX_DOCS = Number(process.env.MAX_DOCUMENT_COUNT || 300)

const parseOnly = process.argv.includes('--parse-only')
const extract = process.argv.includes('--extract')

if (!existsSync(PDF_DIR)) {
  console.error(`Create ${relative(ROOT, PDF_DIR)}/ and put your PDFs in it (see ${relative(ROOT, PDF_DIR)}/README.md).`)
  process.exit(1)
}

// ---- walk -----------------------------------------------------------------
function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) out.push(...walk(p))
    else if (name.toLowerCase().endsWith('.pdf') && !name.startsWith('.')) out.push(p)
  }
  return out
}
const files = walk(PDF_DIR)
if (files.length === 0) {
  console.error('No PDFs found under content/pdfs/.')
  process.exit(1)
}

// ---- filename/folder parsing (no DB needed) -------------------------------
// Real-world libraries are messy: "CLASS 10" with a space, subject folders
// like "Maths" / "S Science", textbook-book subfolders ("first flight"),
// variant duplicate folders ("English_Communicative (1)") and PYQs in folders
// named "test papers all subject". The rules below accept all of that:
//   grade   from any "CLASS 10" / "class-10" / "10" segment (spaces allowed)
//   kind    from folder names (pyq / test papers / question papers / notes /
//           syllabus) or filename tokens (pyq, pq, pqms, qp, paper, question…)
//   chapter from "ch3" / "chapter-3" / a leading "1_" in the filename
//   subject the deepest folder segment that matches a platform subject, with
//           aliases (maths→mathematics, s science→social science, …)
const GRADE_SEG = /^class[-_ ]?(\d{1,2})$|^(\d{1,2})$/
const KIND_FOLDER_TOKENS = [
  ['pyq', 'pyq'],
  ['test paper', 'pyq'],
  ['question paper', 'pyq'],
  ['sample paper', 'pyq'],
  ['previous year', 'pyq'],
  ['papers', 'pyq'],
  ['test', 'pyq'],
  ['notes', 'teacher_notes'],
  ['syllabus', 'syllabus']
]
// Alias → the exact subject name in the platform (grade-scoped matching
// happens later; aliases only normalise the hint).
const SUBJECT_ALIASES = {
  maths: 'mathematics',
  math: 'mathematics',
  's science': 'social science',
  sst: 'social science',
  social: 'social science',
  socialscience: 'social science',
  bio: 'biology',
  chem: 'chemistry',
  phy: 'physics',
  eng: 'english',
  'ap maths': 'applied mathematics',
  'applied maths': 'applied mathematics',
  'applied math': 'applied mathematics',
  apmath: 'applied mathematics',
  apmaths: 'applied mathematics',
  'hindi b': 'hindi (course-b)',
  'hindi-b': 'hindi (course-b)',
  'hindi course b': 'hindi (course-b)'
}

function parseFile(absPath) {
  const rel = relative(PDF_DIR, absPath).replace(/\\/g, '/')
  const segs = rel.split('/').slice(0, -1)
  const name = basename(absPath, extname(absPath))

  let grade = null
  for (const s of segs) {
    const m = s.trim().toLowerCase().match(GRADE_SEG)
    const g = m ? Number(m[1] ?? m[2]) : null
    if (g && g >= 1 && g <= 12) { grade = g; break }
  }
  if (!grade) {
    // flat files like "class-10-science-2023-board.pdf" — read the grade from the name
    const fm = name.toLowerCase().match(/class[-_ ]?(\d{1,2})\b/)
    const g = fm ? Number(fm[1]) : null
    if (g && g >= 1 && g <= 12) grade = g
  }

  let kind = 'textbook'
  for (const s of segs) {
    const norm = s.toLowerCase().replace(/[-_]+/g, ' ').trim()
    for (const [token, k] of KIND_FOLDER_TOKENS) {
      if (norm.includes(token)) { kind = k; break }
    }
    if (kind !== 'textbook') break
  }
  const lower = name.toLowerCase()
  if (
    lower.includes('pyq') ||
    lower.includes('question paper') ||
    lower.includes('test paper') ||
    lower.includes('previous year') ||
    /(^|[^a-z])(pqms|pq|qp)([^a-z]|$)/.test(lower)
  ) {
    kind = 'pyq'
  }

  let chapterNumber = null
  // "ch4" / "chapter-3" / "ch 9" in the NAME — but NOT inside an NCERT book
  // code (kech101, lech201: the "ch" there is part of the code), so the match
  // requires a non-letter before "ch" and a non-digit after the number.
  const ch = lower.match(/(?:^|[^a-z])ch(?:apter)?[-_ ]?(\d{1,2})(?=\D|$)/)
  if (ch) {
    chapterNumber = Number(ch[1])
  } else {
    // "1_eng_communicative.pdf" — a leading number pins the chapter too, but
    // NOT question-paper codes: "2-1-1 English L & L", "31-1-1_Science",
    // "2_C_1 Social Science" are paper set numbers (CBSE subject codes), not
    // chapters. Cap at 15 and reject when more number/separator groups follow.
    const lead = name.match(/^(\d{1,2})[-_ ](.+)$/)
    if (lead) {
      const n = Number(lead[1])
      const rest = lead[2]
      const looksLikeQpCode = /^\d/.test(rest) || /\S*[-_ ]\d/.test(rest)
      if (n >= 1 && n <= 15 && /[a-z]/i.test(rest) && !looksLikeQpCode) chapterNumber = n
    }
  }
  if (chapterNumber == null) {
    // chapter folders: CLASS 12/Physics/ch 9/ray-optics.pdf → 9 (deepest wins)
    for (let i = segs.length - 1; i >= 0; i--) {
      const m = segs[i].toLowerCase().trim().match(/^(?:ch|chapter)[-_ ]?(\d{1,2})$/)
      if (m) { chapterNumber = Number(m[1]); break }
    }
  }

  const title = name
    .replace(/(?:ch|chapter)[-_ ]?\d{1,2}[-_ ]?/gi, '')
    .replace(/^\d{1,2}[-_ ]/, '')
    .replace(/\b(pyq|previous[-_ ]?year|board|sample)\b/gi, '')
    .replace(/[-_.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Untitled PDF'

  // Subject hints: every folder segment, deepest first (a "first flight"
  // subfolder doesn't match anything, but its parent "English_L&L" does).
  // Grade-like and kind-like segments are never used as subject hints.
  const hints = []
  for (let i = segs.length - 1; i >= 0; i--) {
    const norm = segs[i].toLowerCase().replace(/[-_]+/g, ' ').trim()
    if (GRADE_SEG.test(norm)) continue
    if (KIND_FOLDER_TOKENS.some(([t]) => norm.includes(t))) continue
    hints.push(segs[i])
  }
  return { rel, grade, kind, chapterNumber, title, hints }
}

// ---- DB -------------------------------------------------------------------
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!parseOnly && (!SUPABASE_URL || !SERVICE_KEY)) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}
const supabase = parseOnly
  ? null
  : (await import('@supabase/supabase-js')).createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })

async function loadSubjects() {
  const { data, error } = await supabase
    .from('subjects')
    .select('id, name, class_id, classes(id, grade, boards(name))')
    .eq('status', 'active')
  if (error) throw new Error(`Subject lookup failed: ${error.message}`)
  return data ?? []
}
async function loadChapters(subjectId) {
  const { data } = await supabase
    .from('chapters')
    .select('id, number, title')
    .eq('subject_id', subjectId)
    .eq('status', 'active')
    .order('number')
  return data ?? []
}
async function masterProfileId() {
  const { data } = await supabase.from('profiles').select('id').eq('role', 'master_admin').eq('status', 'active').limit(1)
  return data?.[0]?.id ?? null
}
async function documentCount() {
  const { count } = await supabase.from('documents').select('id', { count: 'exact', head: true })
  return count ?? 0
}
async function alreadyRegistered(subjectId, title, kind) {
  const { data } = await supabase
    .from('documents')
    .select('id')
    .eq('subject_id', subjectId)
    .eq('kind', kind)
    .ilike('title', title)
    .limit(1)
  return data?.[0]?.id ?? null
}

function resolveSubject(plan, subjects) {
  let pool = subjects
  if (plan.grade) {
    pool = pool.filter((s) => s.classes?.grade === plan.grade)
    if (pool.length === 0) return { subject: null, reason: `grade ${plan.grade} has no active subjects in the platform yet` }
  }
  const tried = []
  for (const raw of plan.hints) {
    let hint = raw.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
    if (SUBJECT_ALIASES[hint]) hint = SUBJECT_ALIASES[hint]
    tried.push(hint)
    // Exact name first — "science" must not substring-match both
    // "Science" and "Social Science".
    let matches = pool.filter((s) => s.name.toLowerCase() === hint)
    if (matches.length !== 1) {
      matches = pool.filter((s) => {
        const n = s.name.toLowerCase()
        return n.includes(hint) || hint.includes(n)
      })
    }
    if (matches.length === 1) return { subject: matches[0], hintUsed: raw }
    if (matches.length > 1) {
      return {
        subject: null,
        reason: `“${raw}” is ambiguous in grade ${plan.grade ?? '?'} (${matches.map((m) => m.name).join(', ')}) — use a more specific folder name`
      }
    }
    // no match on this hint — try the next one up the tree
  }
  return {
    subject: null,
    reason: `no subject matched (${tried.join(' → ') || 'no folder hints'})${plan.grade ? ` in grade ${plan.grade}` : ''} — create it in master → Curriculum first`
  }
}

// ---- main -----------------------------------------------------------------
const argOption = (name) => {
  const i = process.argv.indexOf(name)
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null
}
const includeFilter = argOption('--filter') // comma-separated substrings — keep matches
const excludeFilter = argOption('--exclude') // comma-separated substrings — drop matches
const matchesAnyList = (rel, list) =>
  String(list)
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .some((s) => rel.toLowerCase().includes(s))

let plans = files.map(parseFile)
const foundTotal = plans.length
if (includeFilter) plans = plans.filter((p) => matchesAnyList(p.rel, includeFilter))
if (excludeFilter) plans = plans.filter((p) => !matchesAnyList(p.rel, excludeFilter))

// Content-hash grouping BEFORE anything else: variant folders ("English_L&L",
// "ENGLISH_L&L (1)", "English_Language_Literature (1)" …) usually hold
// byte-identical downloads — only the first copy of each unique file is
// ever registered. Hashes are remembered across runs in .hashes.json.
const hashOwner = new Map()
let duplicateCount = 0
for (const p of plans) {
  const buf = readFileSync(join(PDF_DIR, p.rel))
  p.sha = createHash('sha256').update(buf).digest('hex')
  p.bytes = buf.length
  if (hashOwner.has(p.sha)) duplicateCount += 1
  else hashOwner.set(p.sha, p.rel)
}

console.log(
  `Found ${foundTotal} PDF(s)` +
    (foundTotal !== plans.length ? `, ${plans.length} after filters` : '') +
    (duplicateCount ? `, ${duplicateCount} byte-identical duplicates` : '') +
    '\n'
)

if (parseOnly) {
  console.log('PARSE-ONLY plan (no DB contacted — subject resolution happens on a real run):\n')
  for (const p of plans) {
    const dup = hashOwner.get(p.sha) !== p.rel ? `\n    ⧉ duplicate of ${hashOwner.get(p.sha)}` : ''
    console.log(`  ${p.rel}\n    kind=${p.kind} grade=${p.grade ?? '?'} chapter=${p.chapterNumber ?? '-'} title="${p.title}"${dup}`)
  }
  console.log('\nNext: node --env-file=.env.local scripts/ingest-local.mjs')
  process.exit(0)
}

const subjects = await loadSubjects()
const uploader = await masterProfileId()
const ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : {}
const priorHashes = existsSync(HASHES) ? JSON.parse(readFileSync(HASHES, 'utf8')) : {}
const registeredHashes = new Set()
let used = await documentCount()
const report = { uploaded: [], skipped: [], failed: [] }

for (const plan of plans) {
  if (ledger[plan.rel]) {
    report.skipped.push(`${plan.rel} — already ingested earlier (doc ${ledger[plan.rel]})`)
    continue
  }
  if (priorHashes[plan.sha] || registeredHashes.has(plan.sha)) {
    report.skipped.push(`${plan.rel} — identical content already ingested (${priorHashes[plan.sha] ?? hashOwner.get(plan.sha)})`)
    continue
  }
  const { subject, reason, hintUsed } = resolveSubject(plan, subjects)
  if (!subject) {
    report.skipped.push(`${plan.rel} — ${reason}`)
    continue
  }
  let chapterId = null
  if (plan.chapterNumber != null) {
    const chapters = await loadChapters(subject.id)
    chapterId = chapters.find((c) => c.number === plan.chapterNumber)?.id ?? null
    if (!chapterId) console.warn(`  ⚠ ${plan.rel}: chapter ${plan.chapterNumber} not found for ${subject.name} — registering without a chapter`)
  }
  const existing = await alreadyRegistered(subject.id, plan.title, plan.kind)
  if (existing) {
    ledger[plan.rel] = existing
    report.skipped.push(`${plan.rel} — a document titled “${plan.title}” already exists for ${subject.name}`)
    continue
  }
  if (used >= MAX_DOCS) {
    report.failed.push(`${plan.rel} — document quota (${MAX_DOCS}) reached; raise MAX_DOCUMENT_COUNT in Vercel and re-run`)
    continue
  }

  const buffer = readFileSync(join(PDF_DIR, plan.rel))
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    report.failed.push(`${plan.rel} — not a valid PDF file`)
    continue
  }
  if (buffer.length > MAX_BYTES) {
    report.failed.push(`${plan.rel} — larger than ${Math.round(MAX_BYTES / 1024 / 1024)} MB limit`)
    continue
  }

  const path = `${randomUUID()}.pdf`
  const { error: upErr } = await supabase.storage.from('documents').upload(path, buffer, {
    contentType: 'application/pdf',
    upsert: false
  })
  if (upErr) {
    report.failed.push(`${plan.rel} — storage upload failed: ${upErr.message}`)
    continue
  }

  const { data: doc, error: insErr } = await supabase
    .from('documents')
    .insert({
      owner_scope: 'master',
      subject_id: subject.id,
      chapter_id: chapterId,
      kind: KINDS.includes(plan.kind) ? plan.kind : 'textbook',
      title: plan.title,
      storage_path: path,
      uploaded_by: uploader,
      status: 'uploaded'
    })
    .select('id')
    .single()
  if (insErr || !doc) {
    report.failed.push(`${plan.rel} — document row failed: ${insErr?.message ?? 'unknown'}`)
    continue
  }
  used += 1
  ledger[plan.rel] = doc.id
  registeredHashes.add(plan.sha)
  priorHashes[plan.sha] = plan.rel

  if (extract) {
    try {
      const pages = []
      // pdf-parse bundles pdf.js v1.10 with NO hasEOL markers — rebuild lines
      // by grouping text items on their Y transform (same as src/lib/pdf.ts),
      // otherwise every page becomes one giant line and downstream
      // heading/topic detection finds nothing.
      const renderPage = async (pageData) => {
        const content = await pageData.getTextContent({ normalizeWhitespace: true, disableCombineTextItems: false })
        const items = (content.items ?? []).filter((i) => typeof i.str === 'string' && i.str !== '')
        const lines = []
        for (const it of items) {
          const t = it.transform ?? []
          const y = typeof t[5] === 'number' ? t[5] : 0
          const x = typeof t[4] === 'number' ? t[4] : 0
          const w = typeof it.width === 'number' && it.width > 0 ? it.width : 0
          const line = lines.find((l) => Math.abs(l.y - y) <= 2.5)
          if (line) line.parts.push({ x, w, s: it.str })
          else lines.push({ y, parts: [{ x, w, s: it.str }] })
        }
        lines.sort((a, b) => b.y - a.y)
        let text = ''
        for (const line of lines) {
          line.parts.sort((a, b) => a.x - b.x)
          for (let i = 0; i < line.parts.length; i++) {
            const p = line.parts[i]
            if (i > 0) {
              const prev = line.parts[i - 1]
              const gap = p.x - (prev.x + prev.w)
              if (gap > 1 && !/\s$/.test(prev.s) && !/^\s/.test(p.s)) text += ' '
            }
            text += p.s
          }
          text += '\n'
        }
        pages.push(text)
        return text
      }
      const pdfParse = (await import('pdf-parse/lib/pdf-parse.js')).default
      const result = await pdfParse(buffer, { pagerender: renderPage, max: 0 })
      const pageCount = result.numpages || pages.length
      const rows = pages.map((raw, i) => {
        const content = String(raw ?? '').replace(/\u0000/g, '').trim()
        return { document_id: doc.id, page_number: i + 1, content, status: content.length === 0 ? 'needs_ocr' : 'pending' }
      })
      await supabase.from('document_pages').delete().eq('document_id', doc.id)
      if (rows.length > 0) await supabase.from('document_pages').insert(rows)
      await supabase.from('documents').update({ status: 'extracted', page_count: pageCount }).eq('id', doc.id)
      const ocr = rows.filter((r) => r.status === 'needs_ocr').length
      report.uploaded.push(`${plan.rel} → ${subject.name} [via ${hintUsed}]${plan.grade ? ` (C${plan.grade})` : ''} · extracted ${pageCount} pages${ocr ? ` · ${ocr} need OCR` : ''}`)
    } catch (err) {
      report.uploaded.push(`${plan.rel} → ${subject.name} [via ${hintUsed}] · REGISTERED (text extraction failed: ${err.message} — use Extract in the UI)`)
    }
  } else {
    report.uploaded.push(`${plan.rel} → ${subject.name} [via ${hintUsed}]${plan.grade ? ` (C${plan.grade})` : ''}${chapterId ? ' · chapter pinned' : ''}`)
  }
}

writeFileSync(LEDGER, JSON.stringify(ledger, null, 2))
writeFileSync(HASHES, JSON.stringify(priorHashes, null, 2))

console.log(`\n=== Result: ${report.uploaded.length} registered · ${report.skipped.length} skipped · ${report.failed.length} failed ===`)
for (const line of report.uploaded) console.log(`  ✓ ${line}`)
for (const line of report.skipped) console.log(`  ⊘ ${line}`)
for (const line of report.failed) console.log(`  ✗ ${line}`)

console.log(`
NEXT STEPS (human, always):
  1. Master → Books & documents: run "Extract text" on each ${extract ? 'remaining' : 'new'} document
     (scanned PDFs show pages marked "needs OCR" — fix or type those pages).
  2. Review the pages, then "Approve & index" — ONLY approved material becomes
     citable by the tutor / paper builder. Nothing was auto-approved here.
  3. Re-running this script is safe: already-ingested files are skipped (ledger:
     content/pdfs/.ingested.json). Delete an entry there to re-ingest a file.`)
