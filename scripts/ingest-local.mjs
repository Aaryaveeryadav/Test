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
 * Folder convention (everything optional except the PDF itself):
 *
 *   content/pdfs/
 *     class-10/                ← grade hint (class-10 / class-12 / 10 / 12)
 *       science/               ← subject hint (matched against subject names)
 *         ch3-light.pdf        ← "ch3" / "chapter-3" pins the chapter number
 *     class-12/
 *       physics/
 *         ch1-electric-charges.pdf
 *     pyq/                     ← "pyq" segment ⇒ kind=pyq (previous-year paper)
 *       class-10-science-2023.pdf
 *     notes/                   ← "notes" segment ⇒ kind=teacher_notes
 *
 *   kind defaults to 'textbook'. Unmatched files are REPORTED and skipped —
 *   nothing is guessed into the wrong subject.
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
import { randomUUID } from 'node:crypto'

const ROOT = process.cwd()
const PDF_DIR = join(ROOT, 'content', 'pdfs')
const LEDGER = join(PDF_DIR, '.ingested.json')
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
function parseFile(absPath) {
  const rel = relative(PDF_DIR, absPath).replace(/\\/g, '/')
  const segs = rel.split('/').slice(0, -1)
  const name = basename(absPath, extname(absPath))

  let grade = null
  for (const s of segs) {
    const m = s.toLowerCase().match(/^class[-_]?(\d{1,2})$|^(\d{1,2})$/)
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
    const k = FOLDER_KINDS[s.toLowerCase()]
    if (k) { kind = k; break }
  }
  const lower = name.toLowerCase()
  for (const [token, k] of [['pyq', 'pyq'], ['previous year', 'pyq'], ['paper', 'pyq']]) {
    if (lower.includes(token)) { kind = 'pyq'; break }
  }

  let chapterNumber = null
  const ch = lower.match(/(?:ch|chapter)[-_ ]?(\d{1,2})/)
  if (ch) chapterNumber = Number(ch[1])

  const title = name
    .replace(/(?:ch|chapter)[-_ ]?\d{1,2}[-_ ]?/gi, '')
    .replace(/\b(pyq|previous[-_ ]?year|board|sample)\b/gi, '')
    .replace(/[-_.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Untitled PDF'

  return { rel, grade, kind, chapterNumber, title, subjectHint: segs.length ? segs[segs.length - 1] : name }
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
  const hint = plan.subjectHint.toLowerCase().replace(/[-_]/g, ' ')
  let pool = subjects
  if (plan.grade) {
    pool = pool.filter((s) => s.classes?.grade === plan.grade)
    if (pool.length === 0) return { subject: null, reason: `grade ${plan.grade} has no active subjects in the platform yet` }
  }
  let matches = pool.filter((s) => {
    const n = s.name.toLowerCase()
    return n.includes(hint) || hint.includes(n)
  })
  if (matches.length === 0) {
    // looser: token overlap ("science-ch1" vs "science")
    const words = hint.split(' ').filter((w) => w.length > 3)
    matches = pool.filter((s) => words.some((w) => s.name.toLowerCase().includes(w)))
  }
  if (matches.length === 0) return { subject: null, reason: `no subject named like “${plan.subjectHint}”${plan.grade ? ` in grade ${plan.grade}` : ''} — create it in master → Curriculum first` }
  if (matches.length > 1 && !plan.grade) return { subject: null, reason: `“${plan.subjectHint}” matches ${matches.length} subjects (${matches.map((m) => `${m.name} C${m.classes?.grade}`).join(', ')}) — put the file in a class-10/ or class-12/ folder` }
  if (matches.length > 1) return { subject: null, reason: `“${plan.subjectHint}” is ambiguous inside grade ${plan.grade} (${matches.map((m) => m.name).join(', ')})` }
  return { subject: matches[0] }
}

// ---- main -----------------------------------------------------------------
const plans = files.map(parseFile)
console.log(`Found ${files.length} PDF(s)\n`)

if (parseOnly) {
  console.log('PARSE-ONLY plan (no DB contacted — subject resolution happens on a real run):\n')
  for (const p of plans) {
    console.log(`  ${p.rel}\n    kind=${p.kind} grade=${p.grade ?? '?'} chapter=${p.chapterNumber ?? '-'} title="${p.title}"`)
  }
  console.log('\nNext: node --env-file=.env.local scripts/ingest-local.mjs')
  process.exit(0)
}

const subjects = await loadSubjects()
const uploader = await masterProfileId()
const ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : {}
let used = await documentCount()
const report = { uploaded: [], skipped: [], failed: [] }

for (const plan of plans) {
  if (ledger[plan.rel]) {
    report.skipped.push(`${plan.rel} — already ingested earlier (doc ${ledger[plan.rel]})`)
    continue
  }
  const { subject, reason } = resolveSubject(plan, subjects)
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

  if (extract) {
    try {
      const pages = []
      const renderPage = async (pageData) => {
        const content = await pageData.getTextContent({ normalizeWhitespace: true, disableCombineTextItems: false })
        let text = ''
        for (const item of content.items) {
          text += item.str ?? ''
          if (item.hasEOL) text += '\n'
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
      report.uploaded.push(`${plan.rel} → ${subject.name}${plan.grade ? ` (C${plan.grade})` : ''} · extracted ${pageCount} pages${ocr ? ` · ${ocr} need OCR` : ''}`)
    } catch (err) {
      report.uploaded.push(`${plan.rel} → ${subject.name} · REGISTERED (text extraction failed: ${err.message} — use Extract in the UI)`)
    }
  } else {
    report.uploaded.push(`${plan.rel} → ${subject.name}${plan.grade ? ` (C${plan.grade})` : ''}${chapterId ? ' · chapter pinned' : ''}`)
  }
}

writeFileSync(LEDGER, JSON.stringify(ledger, null, 2))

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
