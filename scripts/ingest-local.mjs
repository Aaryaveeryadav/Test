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
 * Content-aware (with --extract): the script reads the first pages of every
 * PDF and lets the DOCUMENT decide its context:
 *   • chapter heading inside the file ("CHAPTER 4", "Chapter-4 : Name",
 *     "Ch- 4 Name", Hindi "पाठ 4 : नाम") → the chapter number AND name are
 *     extracted; missing chapters are created with that name and
 *     placeholder-named chapters ("Chapter 4") are renamed from content.
 *   • chapter-wise PYQs attach to their chapter; full papers stay subject-wide.
 *   • byte-identical files collapse to one document; DIFFERENT files with the
 *     same title are all kept (title uniquified) — different question papers
 *     are never dropped; lookalike re-scans (same first-page text, different
 *     bytes) are registered but flagged for review.
 *
 * Usage (on a machine that can reach Supabase — your PC, not a CI box):
 *   node --env-file=.env.local scripts/ingest-local.mjs --parse-only   # plan only, no DB writes
 *   node --env-file=.env.local scripts/ingest-local.mjs                # upload + register
 *   node --env-file=.env.local scripts/ingest-local.mjs --extract      # also extract page text (pdf-parse)
 *
 * .env.local needs:
 *   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=<service key — never commit or paste it anywhere>
 *   MAX_DOCUMENT_COUNT=1500   (optional — raise the quota for big libraries)
 *   INGEST_BOARD=CBSE         (optional — subjects exist once PER BOARD; this
 *                             picks which board to match against, default CBSE)
 *
 * Also content-aware (with --extract):
 *   • subject = CBSE rows only (INGEST_BOARD), so "English" resolves instead of
 *     hitting 9 same-named rows across boards;
 *   • a language folder UNDER a subject folder is the MEDIUM, not the subject
 *     ("Maths/English/ncert-…-chapter-1.pdf" is English-medium Maths);
 *   • NCERT Hindi covers name the book (आरोह/स्पर्श/अंतरा…) → exact course;
 *   • skip reasons are summarised by count at the end of the report.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative, extname, basename } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'

const ROOT = process.cwd()
const PDF_DIR = join(ROOT, 'content', 'pdfs')
const LEDGER = join(PDF_DIR, '.ingested.json')
const HASHES = join(PDF_DIR, '.hashes.json')
const TEXTH = join(PDF_DIR, '.texthashes.json')
const KINDS = ['textbook', 'syllabus', 'teacher_notes', 'pyq', 'other']
const FOLDER_KINDS = { pyq: 'pyq', notes: 'teacher_notes', syllabus: 'syllabus' }
const MAX_BYTES = Number(process.env.MAX_UPLOAD_MB || 25) * 1024 * 1024
const MAX_DOCS = Number(process.env.MAX_DOCUMENT_COUNT || 300)
// The curriculum seeds every subject once PER BOARD (English exists 9× across
// CBSE/ICSE/UP/Bihar/MP/Maharashtra/RBSE/GSEB/KSEAB). Bulk local libraries are
// CBSE/NCERT — match against ONE board (override in .env.local: INGEST_BOARD=UP).
const BOARD = (process.env.INGEST_BOARD || 'CBSE').trim()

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
// Folders that can mark the MEDIUM of the book rather than the subject:
// "Maths/English/ncert-…-chapter-1.pdf" is English-medium MATHEMATICS.
const MEDIUM_WORDS = new Set([
  'english', 'hindi', 'urdu', 'punjabi', 'sanskrit', 'bengali', 'gujarati',
  'marathi', 'tamil', 'telugu', 'kannada', 'malayalam'
])
const CORE_SUBJECT_WORDS = new Set([
  'mathematics', 'applied mathematics', 'science', 'social science', 'english',
  'hindi', 'hindi core', 'hindi elective', 'hindi course a', 'hindi (course-b)',
  'sanskrit', 'physics', 'chemistry', 'biology', 'accountancy',
  'business studies', 'economics', 'geography', 'history', 'political science',
  'psychology', 'sociology'
])
const SUBJECTY = (norm) => CORE_SUBJECT_WORDS.has(SUBJECT_ALIASES[norm] ?? norm)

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

  // Question-paper files ("31-1-1_Science", "67-2-1 Accountancy", "2_C_1 Social
  // Science" …) carry CBSE set codes, not chapters — keep the code in the
  // title so every SET stays a distinct document (two papers from the same
  // subject share the cleaned name otherwise).
  // downloader prefixes ("1160-1_2-4-1 English…") sit in front of the set code
  const stripped = name.replace(/^\d{3,4}[-_ ]\d{1,2}[-_ ](?=\d{1,2}[-_ ]\d)/, '')
  const qpCode = stripped.match(/^(\d{1,2})[-_ ]([A-Za-z]?\d{1,2}|[A-Za-z])[-_ ]([A-Za-z]?\d{1,2}|[A-Za-z])[-_ ](.+)$/)
  if (qpCode && kind === 'textbook') kind = 'pyq' // a 3-part CBSE set code is always a question paper
  let title
  if (qpCode) {
    const base = qpCode[4]
      .replace(/\b(pyq|previous[-_ ]?year|board|sample)\b/gi, '')
      .replace(/[-_.]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase())
    title = `${base || 'Question Paper'} (set ${qpCode[1]}-${qpCode[2]}-${qpCode[3]})`
  } else {
    title = name
      .replace(/(?:ch|chapter)[-_ ]?\d{1,2}[-_ ]?/gi, '')
      .replace(/^\d{1,2}[-_ ]/, '')
      .replace(/\b(pyq|previous[-_ ]?year|board|sample)\b/gi, '')
      .replace(/[-_.]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Untitled PDF'
  }

  // Subject hints: every folder segment, deepest first (a "first flight"
  // subfolder doesn't match anything, but its parent "English_L&L" does).
  // Grade-like and kind-like segments are never used as subject hints.
  const hints = []
  for (let i = segs.length - 1; i >= 0; i--) {
    const norm = segs[i].toLowerCase().replace(/[-_]+/g, ' ').trim()
    if (GRADE_SEG.test(norm)) continue
    if (KIND_FOLDER_TOKENS.some(([t]) => norm.includes(t))) continue
    // a language-named folder UNDER a subject folder is the medium, not the
    // subject: "Maths/English/…" → the subject comes from the parent
    if (i > 0 && MEDIUM_WORDS.has(norm)) {
      const parentNorm = segs[i - 1]
        .toLowerCase()
        .replace(/[-_]+/g, ' ')
        .replace(/^\d+[\s_-]*/, '')
        .trim()
      if (SUBJECTY(parentNorm)) continue
    }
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

// Identical files are already collapsed by content hash upstream — so if two
// DIFFERENT files end up with the same title they are genuinely different
// material (e.g. two re-scans or two sets sharing a cleaned name) and BOTH
// must be kept. Uniquify instead of skipping; never silently drop a PDF.
async function uniqueTitle(subjectId, kind, base) {
  let candidate = base
  for (let i = 2; i < 60; i++) {
    const { data } = await supabase
      .from('documents')
      .select('id')
      .eq('subject_id', subjectId)
      .eq('kind', kind)
      .ilike('title', candidate)
      .limit(1)
    if (!data?.length) return candidate
    candidate = `${base} (${i})`
  }
  return `${base} (${Date.now().toString(36)})`
}

// ---- content-aware context ("read the PDF, not just the filename") --------
// Deterministic pattern matching on the extracted text of the first pages —
// no LLM, no network, reproducible, fast enough for thousands of files.
// It picks up what the document says about itself:
//   "CHAPTER 4" / "Chapter-4 : Quadratic Equations" / "Ch- 4 Quadratic
//   Equations" (chapter-wise tests) / Hindi "पाठ 4 : साँप"
// → chapter number AND chapter name. The name titles the chapter when one
// has to be created and fills in placeholder-named chapters; chapter-wise
// PYQs get attached to their chapter, full papers stay subject-wide.
// NCERT textbook covers carry the book name, which pins the exact Hindi
// course — Kshitij/Kritika = Course A, Sparsh/Sanchayan = Course B,
// Aroh/Vitan = Core, Antra/Antral = Elective. Read from the extracted first
// pages; the found hint is AUTHORITATIVE (never falls through to a vaguer
// folder hint — क्षितिज must not land in Course B just because its folder
// says "Hindi").
const BOOK_HINTS = [
  ['आरोह', 'hindi core', 'Aroh'],
  ['वितान', 'hindi core', 'Vitan'],
  ['अंतराल', 'hindi elective', 'Antral'],
  ['अंतरा', 'hindi elective', 'Antra'],
  ['स्पर्श', 'hindi (course-b)', 'Sparsh'],
  ['संचयन', 'hindi (course-b)', 'Sanchayan'],
  ['क्षितिज', 'hindi course a', 'Kshitij'],
  ['कृतिका', 'hindi course a', 'Kritika']
]
function detectBookHint(pageTexts) {
  const head = (pageTexts ?? []).slice(0, 2).join('\n')
  if (!head) return null
  for (const [needle, hint, label] of BOOK_HINTS) if (head.includes(needle)) return { hint, label }
  return null
}

// ---------------------------------------------------------------------------
// English-only ingest. CBSE bilingual papers render Hindi in legacy 8-bit
// fonts (glyphs mapped onto ASCII/Latin-1, or into the Unicode Private Use
// Area) and Hindi-medium books are plain Unicode Devanagari. Neither renders
// usefully in the app (tofu boxes) and both poison the search index, so:
//   • documents that are overwhelmingly non-English are SKIPPED
//   • stray Hindi/legacy lines inside otherwise-English papers are STRIPPED
// English question text is never touched — a question may span pages, and the
// English half of a bilingual paper must survive intact.
// ---------------------------------------------------------------------------
const SA_NON_ENGLISH_RE = /[\u0600-\u06FF\u0900-\u097F\u0A00-\u0A7F\uA8E0-\uA8FF\u1CD0-\u1CFF]/
const SA_PUA_RE = /[\uE000-\uF8FF]/
const SA_LEGACY_WORDS_RE = /(AWdm|EWoZ|VWm|Zht|hmoVm|hmoJm|Zm_|_mZd|gmBO|gmnoj|gmBμO|nXmWm|amXm|XmoZm|aIZ|N>moQ>r|It\{ME|na_mUw|bJ\^J|AZwnmV|AZwgma|n\[anmQ>r|n\[anW|g_mZ|Mm\`Zm|\{S>e)/
const SA_BENIGN_LATIN1 = /[\u00b0\u00b1\u00b2\u00b3\u00b5\u00d7\u00f7\u00bc\u00bd\u00be\u2013\u2014\u2018\u2019\u201c\u201d\u2026]/g

function isHindiLine(line) {
  if (SA_NON_ENGLISH_RE.test(line)) return true
  const pua = (line.match(SA_PUA_RE) ?? []).length
  const letters = (line.match(/[A-Za-z]/g) ?? []).length
  if (pua > 0 && pua > letters) return true // Hindi glyphs hidden in PUA codepoints
  if (/\$|\{|`/.test(line)) return true // legacy-font matra/conjunct slots — never in English text
  // any Latin-1 char outside the benign scientific set means a legacy-font glyph
  const t = line.replace(SA_BENIGN_LATIN1, '').replace(/[\u00b7\u00d7\u00be\u00ae\u00b0\u00ba\u00b1\u00b2\u00b3\u00b5\u00bc\u00bd\u00f7]/g, '')
  if (/[^\x00-\x7F]/.test(t)) return true
  if (/[A-Za-z][\u0300-\u036F]/.test(t)) return true
  if (/[A-Za-z]_|_[A-Za-z]|[A-Za-z]\^|\^[A-Za-z]/.test(line)) return true
  return SA_LEGACY_WORDS_RE.test(line)
}

function sanitizePageText(text) {
  const lines = String(text ?? '').split('\n')
  let dropped = 0
  const kept = []
  for (const raw of lines) {
    const line = raw.replace(/[\u200B-\u200F\uFEFF]/g, '')
    if (!line.trim()) { kept.push(''); continue }
    if (!/[A-Za-z0-9]/.test(line)) { dropped++; continue } // tofu runs / symbol-only noise
    if (isHindiLine(line)) { dropped++; continue }
    const cleaned = line.replace(/[\uE000-\uF8FF\u0300-\u036F]/g, '').trimEnd()
    // husk filter: after stripping hidden-font glyphs, a line with neither a
    // 2+ letter English word nor digits/percent is punctuation debris from a
    // removed Hindi line — drop it (real MCQ options like "(a) 400%" survive).
    const sansRoman = cleaned.replace(/\b[ivxlcdm]+\b/gi, '')
    if (!/[A-Za-z]{2,}/.test(sansRoman) && !/[0-9%]/.test(cleaned)) { dropped++; continue }
    kept.push(cleaned)
  }
  return { text: kept.join('\n').replace(/\n{3,}/g, '\n\n'), dropped }
}

function gateEnglishOnly(pageTexts) {
  let hindiLines = 0, textLines = 0
  for (const t of pageTexts) {
    if (!t?.trim()) continue
    for (const line of t.split('\n')) {
      if (!line.trim() || !/[A-Za-z0-9]/.test(line)) continue
      textLines++
      if (isHindiLine(line)) hindiLines++
    }
  }
  // Bilingual English-medium papers are ~50% Hindi (the Hindi half is printed
  // alongside English) and MUST be kept — only predominantly non-English
  // documents (Hindi-medium books, Urdu/Punjabi/VI papers) are skipped.
  return { keep: textLines === 0 || hindiLines / textLines <= 0.7, hindiLines, textLines }
}

const CHAPTER_NAME_STOP = new Set([
  'test', 'tests', 'pyq', 'paper', 'papers', 'question paper', 'exam',
  'examination', 'worksheet', 'assignment', 'notes', 'practice', 'revision',
  'mcq', 'mcqs', 'sample', 'solution', 'solutions', 'answers'
])
function cleanChapterName(raw) {
  let name = String(raw ?? '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/\s*\d{1,4}\s*$/, '')
    .replace(/[\s.:;—–\-_]+$/, '')
    .replace(/\s+(test|exam|examination|worksheet|assignment|pyq|mcqs?)(\s+papers?)?$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!name || name.length < 3 || name.length > 80) return null
  // at least 3 real letters (kills "M.M", page numbers, "4-5" …)
  if (name.replace(/[^a-z\u0900-\u097F]/gi, '').length < 3) return null
  if (!/[a-z\u0900-\u097F]/i.test(name)) return null // must contain letters (Hindi or Latin)
  if (CHAPTER_NAME_STOP.has(name.toLowerCase())) return null
  return name
}
function detectChapterContext(pageTexts) {
  const head = (pageTexts ?? []).slice(0, 2).join('\n')
  if (!head) return null
  const lines = head.split('\n').map((s) => s.trim()).filter(Boolean)
  for (let i = 0; i < Math.min(lines.length, 14); i++) {
    const m = lines[i].match(/^\s*(?:chapter|ch\.?)\s*[-_.:#()]?\s*(\d{1,2})\b\s*(?::|[.\-–—)\]])?\s*(.*)$/i) ||
      lines[i].match(/^\s*(?:पाठ|अध्याय)\s*[-_.:#()]?\s*(\d{1,2})\s*(?::|[.\-–—)\]])?\s*(.*)$/)
    if (!m) continue
    const number = Number(m[1])
    if (number < 1 || number > 30) continue
    const hadNameText = String(m[2] ?? '').trim().length > 0
    let name = cleanChapterName(m[2])
    if (!name && !hadNameText) {
      // NCERT openers often print the number and the name on separate lines:
      // "CHAPTER 4" \n "Carbon and its Compounds" — peek the next line(s).
      for (let j = i + 1; j <= Math.min(i + 2, lines.length - 1); j++) {
        if (/^\s*(?:chapter|ch\.?|पाठ|अध्याय)\s*[-_.:#()]?\s*\d/i.test(lines[j])) break
        const candidate = cleanChapterName(lines[j])
        if (candidate && /^[A-Z\u0900-\u097F“"]/.test(candidate)) { name = candidate; break }
        if (candidate) break
      }
    }
    return { number, name }
  }
  return null
}

// Chapters the system itself may have created earlier with placeholder names —
// safe to rename from extracted content. Anything a human typed (a real
// subject-style name) is never touched.
const AUTO_CHAPTER_TITLE = /^(chapter|ch\.?|unit)\s*[-_.#]?\s*\d{1,2}$|^\d{1,2}$|^untitled.*$/i
const JUNK_CHAPTER_TITLE = /^ncert books? class \d+/i
const isAutoChapterTitle = (t) => AUTO_CHAPTER_TITLE.test(t) || JUNK_CHAPTER_TITLE.test(t) || t.length > 60
async function ensureChapter(subject, number, name) {
  const chapters = await loadChapters(subject.id)
  const found = chapters.find((c) => c.number === number)
  if (found) {
    if (name && isAutoChapterTitle(found.title.trim()) && found.title.trim().toLowerCase() !== name.toLowerCase()) {
      const { error } = await supabase.from('chapters').update({ title: name }).eq('id', found.id)
      if (!error) return { id: found.id, renamed: found.title }
      return { id: found.id }
    }
    return { id: found.id }
  }
  const title = name || `Chapter ${number}` // number comes from the file/content — nothing invented
  const { data, error } = await supabase
    .from('chapters')
    .insert({ subject_id: subject.id, number, title })
    .select('id, title')
    .single()
  if (error) {
    const again = await loadChapters(subject.id) // unique(subject_id, number) race — re-check
    return { id: again.find((c) => c.number === number)?.id ?? null, error: error.message }
  }
  return { id: data.id, created: title }
}

function resolveSubject(plan, subjects) {
  let pool = subjects
  if (plan.grade) {
    pool = pool.filter((s) => s.classes?.grade === plan.grade)
    if (pool.length === 0) return { subject: null, reason: `grade ${plan.grade} has no active subjects in the platform yet` }
  }
  // The same subject exists once per board (English ×9 in grade 10) — restrict
  // to the configured board so a common name resolves to exactly one row.
  // If the board name does not exist, fall back to the whole pool.
  const boardPool = pool.filter((s) => (s.classes?.boards?.name ?? '').toLowerCase() === BOARD.toLowerCase())
  if (boardPool.length > 0) pool = boardPool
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
      const uniq = [...new Set(matches.map((m) => m.name))]
      return {
        subject: null,
        reason: `“${raw}” is ambiguous in grade ${plan.grade ?? '?'} (${uniq.join(', ')}) — use a more specific folder name`
      }
    }
    // A book name read from the PDF's own cover is authoritative — never fall
    // through to a vaguer folder hint (Kshitij must not land in Course B).
    if (plan.bookHint && hint === plan.bookHint.hint) {
      return {
        subject: null,
        reason: `the PDF itself says “${plan.bookHint.label}” → ${plan.bookHint.hint}, which is not in the grade ${plan.grade ?? '?'} curriculum — create that subject (or move the file)`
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
const priorText = existsSync(TEXTH) ? JSON.parse(readFileSync(TEXTH, 'utf8')) : {}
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
  if (used >= MAX_DOCS) {
    report.failed.push(`${plan.rel} — document quota (${MAX_DOCS}) reached; raise MAX_DOCUMENT_COUNT in .env.local and re-run`)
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

  // Extract FIRST (locally, straight from the buffer) so the document's own
  // text — its chapter heading — can decide the context before the row lands.
  let pages = null
  let pageCount = 0
  let extractErr = null
  if (extract) {
    pages = []
    try {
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
      pageCount = result.numpages || pages.length
    } catch (err) {
      pages = null
      extractErr = err
    }
  }

  // ---- English-only ingest: skip non-English docs, strip stray Hindi lines --
  if (pages) {
    const hindiFolder = plan.rel.split('/').some((s) => s.trim().toLowerCase() === 'hindi')
    const nonEnglishName = /(?:^|[^A-Za-z])(VI|Blind|Punjabi|Urdu)(?=[^A-Za-z]|$)/i.test(plan.rel)
    const gate = gateEnglishOnly(pages)
    if (hindiFolder || nonEnglishName || !gate.keep) {
      const why = hindiFolder
        ? 'Hindi medium'
        : nonEnglishName
          ? 'VI/blind/Urdu/Punjabi variant'
          : `${gate.hindiLines}/${gate.textLines} text lines are non-English`
      report.skipped.push(`${plan.rel} — skipped (English-only ingest: ${why})`)
      continue
    }
    let strippedLines = 0
    for (let i = 0; i < pages.length; i++) {
      const r = sanitizePageText(pages[i])
      if (r.text !== pages[i]) pages[i] = r.text
      strippedLines += r.dropped
    }
    if (strippedLines > 0) {
      report.sanitizedDocs = (report.sanitizedDocs ?? 0) + 1
      report.hindiLinesStripped = (report.hindiLinesStripped ?? 0) + strippedLines
    }
  }

  // ---- context: the PDF's own cover names the book → exact Hindi course etc.
  const bookHint = pages ? detectBookHint(pages) : null
  if (bookHint) plan.hints.unshift(bookHint.hint)
  plan.bookHint = bookHint

  const { subject, reason, hintUsed } = resolveSubject(plan, subjects)
  if (!subject) {
    report.skipped.push(`${plan.rel} — ${reason}`)
    continue
  }

  // ---- context: chapter from the CONTENT, falling back to the filename -----
  let chapterId = null
  let chapterTag = ''
  const notes = []
  const ctx = pages ? detectChapterContext(pages) : null
  let chapterNumber = plan.chapterNumber
  let chapterName = null
  if (ctx?.name) {
    // a content heading WITH a name is the strongest evidence
    if (plan.chapterNumber != null && plan.chapterNumber !== ctx.number) {
      notes.push(`filename said chapter ${plan.chapterNumber} but the content heading is ${ctx.number} — used content`)
    }
    chapterNumber = ctx.number
    chapterName = ctx.name
  } else if (ctx && plan.chapterNumber == null) {
    chapterNumber = ctx.number
  } else if (ctx && plan.chapterNumber !== ctx.number) {
    notes.push(`content heading chapter ${ctx.number} ignored — filename pins ${plan.chapterNumber}`)
  }
  if (chapterNumber != null) {
    const ch = await ensureChapter(subject, chapterNumber, chapterName)
    if (ch.id) {
      chapterId = ch.id
      chapterTag = ` · chapter ${chapterNumber}${chapterName ? `: ${chapterName}` : ''}`
      if (ch.created) notes.push(`created chapter ${chapterNumber} “${ch.created}”`)
      if (ch.renamed) notes.push(`renamed “${ch.renamed}” → “${chapterName}”`)
    } else {
      notes.push(`chapter ${chapterNumber} unavailable${ch.error ? ` (${ch.error})` : ' — registered subject-wide'}`)
    }
  }

  // Identical files are collapsed by hash upstream — so a title collision here
  // means DIFFERENT content, and different question papers are never dropped.
  const title = await uniqueTitle(subject.id, plan.kind, plan.title)
  if (title !== plan.title) notes.push(`title already in use — kept as “${title}” (content differs)`)

  // Near-duplicate flag: same first-page text but different bytes (a re-scan /
  // re-download of the same paper). Registered anyway, flagged for review —
  // only byte-identical files are removed automatically.
  let textSha = null
  if (pages && pages.some((p) => p.trim().length > 0)) {
    textSha = createHash('sha256')
      .update(pages.slice(0, 2).join('\n').toLowerCase().replace(/\s+/g, ' ').trim())
      .digest('hex')
    if (priorText[textSha] && priorText[textSha] !== plan.rel) {
      notes.push(`possible duplicate of ${priorText[textSha]} (same first-page text) — review in master`)
    }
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
      title,
      storage_path: path,
      uploaded_by: uploader,
      status: pages && pages.length > 0 ? 'extracted' : 'uploaded',
      ...(pages && pages.length > 0 ? { page_count: pageCount } : {})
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
  if (textSha && !priorText[textSha]) priorText[textSha] = plan.rel

  if (pages && pages.length > 0) {
    const rows = pages.map((raw, i) => {
      const content = String(raw ?? '').replace(/\u0000/g, '').trim()
      return { document_id: doc.id, page_number: i + 1, content, status: content.length === 0 ? 'needs_ocr' : 'pending' }
    })
    await supabase.from('document_pages').delete().eq('document_id', doc.id)
    if (rows.length > 0) await supabase.from('document_pages').insert(rows)
    const ocr = rows.filter((r) => r.status === 'needs_ocr').length
    report.uploaded.push(
      `${plan.rel} → ${subject.name} [via ${hintUsed}]${plan.grade ? ` (C${plan.grade})` : ''}${chapterTag}` +
        ` · extracted ${pageCount} pages${ocr ? ` · ${ocr} need OCR` : ''}` +
        (notes.length ? ` · ${notes.join(' · ')}` : '')
    )
  } else {
    const suffix = extract && extractErr ? ` · REGISTERED (text extraction failed: ${extractErr.message} — use Extract in the UI)` : ''
    report.uploaded.push(
      `${plan.rel} → ${subject.name} [via ${hintUsed}]${plan.grade ? ` (C${plan.grade})` : ''}${chapterTag}${suffix}` +
        (notes.length ? ` · ${notes.join(' · ')}` : '')
    )
  }
}

writeFileSync(LEDGER, JSON.stringify(ledger, null, 2))
writeFileSync(HASHES, JSON.stringify(priorHashes, null, 2))
writeFileSync(TEXTH, JSON.stringify(priorText, null, 2))

console.log(`\n=== Result: ${report.uploaded.length} registered · ${report.skipped.length} skipped · ${report.failed.length} failed ===`)
for (const line of report.uploaded) console.log(`  ✓ ${line}`)
for (const line of report.skipped) console.log(`  ⊘ ${line}`)
for (const line of report.failed) console.log(`  ✗ ${line}`)

if (report.skipped.length > 8) {
  const byReason = new Map()
  for (const line of report.skipped) {
    const reason = line.includes(' — ') ? line.slice(line.indexOf(' — ') + 3) : line
    byReason.set(reason, (byReason.get(reason) ?? 0) + 1)
  }
  console.log('\n=== Skips by reason ===')
  for (const [reason, n] of [...byReason.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(5)} × ${reason}`)
  }
}

console.log(`
NEXT STEPS (human, always):
  1. Master → Books & documents: run "Extract text" on each ${extract ? 'remaining' : 'new'} document
     (scanned PDFs show pages marked "needs OCR" — fix or type those pages).
  2. Review the pages, then "Approve & index" — ONLY approved material becomes
     citable by the tutor / paper builder. Nothing was auto-approved here.
  3. Re-running this script is safe: byte-identical files are skipped
     (ledger: content/pdfs/.ingested.json + .hashes.json); files with the
     same title but DIFFERENT content are all kept — delete a ledger entry
     to re-ingest a file.`)
