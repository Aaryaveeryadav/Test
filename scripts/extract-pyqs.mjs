#!/usr/bin/env node
/**
 * Extract structured PYQ rows from indexed CBSE board question papers.
 *
 * Input : one JSON file per paper (see ingest/pyqs/set-31-1-1.json):
 *         { document_id, title, year, set, pages: [{ p, t }] }
 *         (English pages only — Hindi/Punjabi/Urdu pages are skipped by this
 *          platform's English-only content rule.)
 * Output: JSON rows matching the `pyqs` table (subject_id filled at insert
 *         time by the operator), plus stats. Nothing is invented: question
 *         text is verbatim from the indexed pages; marks come from the
 *         paper's own section instructions; chapter mapping is a keyword
 *         score against the chapter map (ingest/pyqs/chapter-map.json) and
 *         unmapped questions are left with chapter_id null for review.
 *
 * Usage: node scripts/extract-pyqs.mjs ingest/pyqs/set-31-1-1.json [out.json]
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const DEVANAGARI = /[\u0900-\u097F]/

export function cleanPage(t) {
  return t
    .split('\n')
    .filter((l) => {
      const s = l.trim()
      if (!s) return false
      if (s === '*ECNEICS*') return false // mirrored "SCIENCE" page header
      if (/^\*\d+\/\d+(\/\d+)?\*\s*\d*\s*#\s*\[\s*P\.T\.O\.\s*\]$/.test(s)) return false // page footer
      return true
    })
    .join('\n')
}

/** Parse "Section X – Questions No. N1 to N2 ... carries/carrying M marks" rules. */
function parseSectionMarks(text) {
  const marksByQ = {}
  const re = /Section\s+([A-E])\s*(?:[–—-]\s*)?Questions\s*(?:No\.?|number)?\s*(\d{1,2})\s*(?:to|and)\s*(\d{1,2})[\s\S]{0,220}?carr\w*\s*(\d{1,2})\s*marks?/gi
  for (const m of text.matchAll(re)) {
    const [, , from, to, marks] = m
    for (let q = Number(from); q <= Number(to); q++) marksByQ[q] = Number(marks)
  }
  return marksByQ
}

const AR_NOISE = [
  /^For Questions number \d+ to \d+,? two statements/,
  /^Assertion\s+\(A\)\s+and\s+the\s+other\s+labelled/,
  /^answer\s+to\s+these\s+questions\s+from\s+the\s+codes/,
  /^below\.$/,
  /^\([A-D]\)\s+(?:Both\s+Assertion|Assertion\s+\(A\))/,
  /^(?:the\s+)?correct\s+explanation\s+of\b/, // continuation of the A/R code legend lines
  /^Questions\s+(?:no\.?|number)\s*\d+\s+to\s+\d+\s+are\b/, // "Questions no. 21 to 26 are Very Short Answer..."
  /^The\s+following\s+questions\s+are\s+Source-based/, // Section E preamble
  /^carefully\s+and\s+answer\s+the\s+questions\s+that\s+follow\.$/
]

export function extractQuestions(text) {
  const lines = text.split('\n')
  const questions = [] // { no, lines[] }
  let current = null
  let sectionSeen = false
  for (const raw of lines) {
    const line = raw.replace(/[ \t]+/g, ' ').trim()
    if (!line) continue
    if (/^SECTION[\s-]*[A-E]\b/.test(line)) {
      sectionSeen = true
      continue
    }
    if (AR_NOISE.some((re) => re.test(line))) continue
    const qm = sectionSeen ? line.match(/^([1-9]\d?)\.\s*(.*)$/) : null
    if (qm) {
      current = { no: Number(qm[1]), lines: [qm[2]] }
      questions.push(current)
    } else if (current) {
      current.lines.push(line)
    }
    // lines before the first section/question are paper front matter — dropped
  }
  return questions
}

/** Parse a case-study question bank (fixture "format": "case-bank"): no sections —
 *  each sequential "N." heading starts a case row ("answer any four questions
 *  from N.1 to N.5"); "N.M" sub-questions stay verbatim inside the case row;
 *  printed Answer-Key blocks are skipped. */
function extractCaseBank(text) {
  const lines = text.split('\n')
  const questions = []
  let current = null
  let seen = 0
  let inAnswerKey = false
  for (const raw of lines) {
    const line = raw.replace(/[ \t]+/g, ' ').trim()
    if (!line) continue
    const cm = line.match(/^(\d{1,2})\.\s+(.*)$/)
    if (cm && Number(cm[1]) === seen + 1) {
      seen = Number(cm[1])
      inAnswerKey = false
      current = { no: seen, lines: [cm[2]] }
      questions.push(current)
      continue
    }
    if (!current) continue // front matter before case 1
    if (inAnswerKey) continue
    if (
      /^(Answer|Key)\b/.test(line) ||
      /^\d{1,2}\.\d\s*[-–:(]/.test(line) ||
      /^\d{1,2}\.\d\s*\([a-d]\)/.test(line)
    ) {
      inAnswerKey = true
      continue
    }
    current.lines.push(line)
  }
  return questions
}

// --- 2026 E2 format: marks printed against each question --------------------
// "1. Name the enzyme … : 1" (clean text) or a standalone digits line after the
// stem (OCR splits the line). Sub-part markers split the stem from the options.
const MARKER_RE = /^\((?:[A-Da-d]|[ivxIVX]+)\)/

export function extractQuestionMarks(lines) {
  const scanTrailing = (l) => {
    // punctuation-anchored: "… : 1", "… 2+1=3", "… is to - 1"
    const m = l.match(/([:?.=-])\s*(\d{1,2})\s*$/)
    if (!m) return null
    const n = Number(m[2])
    if (n < 1 || n > 5) return null
    const before = l.slice(0, l.length - m[0].length).trimEnd()
    // reject genuine values: a PURE ratio/equation operand ("2 : 1", "2=1") —
    // but keep sums ("2+1=3" → 3) — and value words ("pH 7", "no. 1").
    // 'group' is deliberately NOT a value word: 2026 papers print marks as
    // "…the functional group : 1".
    if (/^\d{1,2}\s*[:=]$/.test(before)) return null
    if (/\b(?:ph|no|code)\.?$/i.test(before)) return null
    return n
  }
  // "… : 1+1", "…CH,COCH3 2+1", "… 1+1+2", "…reactions taking place. 3x1",
  // "…mixed with water. 5×1" — 2026 multi-part questions print a mark
  // EXPRESSION over the sub-parts: '+' adds, '×'/'x' multiplies.
  const scanSum = (l) => {
    const m = l.match(/(?:^|\s)((?:\d{1,2}\s*[+×x]\s*){1,3}\d{1,2})\s*$/)
    if (!m) return null
    const tokens = m[1].split(/\s*([+×x])\s*/)
    let ok = true
    for (let i = 0; i < tokens.length; i += 2) {
      if (!(Number(tokens[i]) >= 1 && Number(tokens[i]) <= 5)) ok = false
      if (i + 1 < tokens.length && !/^[+×x]$/.test(tokens[i + 1])) ok = false
    }
    if (!ok) return null
    // × first (precedence), then +
    const pass1 = [Number(tokens[0])]
    for (let i = 1; i < tokens.length; i += 2) {
      if (tokens[i] === '×' || tokens[i] === 'x') pass1[pass1.length - 1] *= Number(tokens[i + 1])
      else pass1.push(Number(tokens[i + 1]))
    }
    const total = pass1.reduce((a, b) => a + b, 0)
    return total >= 1 && total <= 8 ? total : null
  }
  const standalone = (l) => {
    const s = l.trim()
    const m = s.match(/^(\d{1,2})$/)
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 5) return Number(m[1])
    const sum = scanSum(s)
    return sum
  }
  const scanLine = (l) => scanTrailing(l) ?? scanSum(l)
  const stemEnd = lines.findIndex((l) => MARKER_RE.test(l))
  const stemSide = stemEnd > 0 ? lines.slice(0, stemEnd) : lines.slice()
  // 1) trailing digits on the question-start line ("… stomach : 1")
  const first = stemSide[0]?.trim()
  if (first) {
    const t = scanLine(first)
    if (t !== null) return t
  }
  // 2) standalone digits/sum line in the stem part (OCR line-split: "…also." / "3")
  for (const raw of stemSide) {
    const t = standalone(raw)
    if (t !== null) return t
  }
  // 3) trailing digits on other stem-side lines (instruction lines like
  //    "Choose the correct option : 1")
  for (let i = stemSide.length - 1; i >= (first ? 1 : 0); i--) {
    const t = scanLine(stemSide[i].trim())
    if (t !== null) return t
  }
  // 4) standalone digits/sum line anywhere — multi-part marks often print
  //    after the LAST sub-part ("…(b) …\n4")
  for (const raw of lines) {
    const t = standalone(raw)
    if (t !== null) return t
  }
  // 5) trailing digits/sum anywhere (last line first) — "…equation. 2+1=3"
  for (let i = lines.length - 1; i >= 0; i--) {
    const t = scanLine(lines[i].trim())
    if (t !== null) return t
  }
  return null
}

// --- OCR cleanup: duplicate question numbers from the second (language)
// column's transliterated lines ("37. …" in both columns). Keep the variant
// whose text looks more like English prose; log every choice for review.
const dedupeStats = { phantoms: 0 }

const COMMON_WORDS = new Set(
  ('the of and to in is are was which following given name state why what how when with for from draw write list ' +
    'identify choose correct option figure diagram answer each not between its their this that these those shown ' +
    'above below help labelled questions question does depend placed according happen conclusions illustrate').split(' ')
)

function englishScore(lines) {
  let hits = 0
  let words = 0
  for (const line of lines) {
    for (const t of line.toLowerCase().match(/[a-z]+/g) ?? []) {
      words++
      if (COMMON_WORDS.has(t)) hits++
    }
  }
  return { hits, words }
}

function dedupeQuestions(questions, log) {
  const byNo = new Map()
  let phantoms = 0
  for (const q of questions) {
    const prev = byNo.get(q.no)
    if (!prev) {
      byNo.set(q.no, q)
      continue
    }
    const a = englishScore(q.lines)
    const b = englishScore(prev.lines)
    // OCR table values ("0.05" → a "0."/"05" block) and mojibake stubs create
    // variants with NO English words at all — pure phantoms, never real rows
    if (a.hits === 0 && a.words === 0 && b.hits === 0 && b.words === 0) {
      phantoms++
      log.push(`Q${q.no}: dropped phantom block(s)`)
      byNo.delete(q.no)
      continue
    }
    let keep = q
    let drop = prev
    if (b.hits > a.hits || (b.hits === a.hits && b.words >= a.words)) {
      keep = prev
      drop = q
    }
    // the dropped twin (other language column) often preserved the printed
    // marks digit where the kept variant's OCR lost it — keep it for the
    // marks fallback in main()
    if (!keep.marksAlt) keep.marksAlt = drop.lines
    log.push(`Q${q.no}: kept variant (eng ${keep === q ? a.hits : b.hits}/${keep === q ? a.words : b.words}w) over (eng ${keep === q ? b.hits : a.hits}/${keep === q ? b.words : a.words}w)`)
    byNo.set(q.no, keep)
  }
  dedupeStats.phantoms = phantoms
  return [...byNo.values()].sort((x, y) => x.no - y.no)
}

function finishQuestion(q) {
  // Strip trailing printed marks digits ("function. 2", "? 1 1") but keep
  // genuine values: after : or = ("2 : 1"), or after value words (pH, no., code).
  const body = q.lines
    .map((l) => l.replace(/(?:\s+\d{1,2})+$/, (m) => {
      const before = l.slice(0, l.length - m.length).trimEnd()
      if (/\d\s*[:=]$/.test(before)) return m // ratio/equation like "2 : 1"
      if (/\b(?:ph|no|code|number|class|group|set)\.?$/i.test(before)) return m
      return ''
    }))
    .join('\n')
  const clean = body.replace(/\n{2,}/g, '\n').trim()
  if (clean.length < 15) return null // figure-only fragments etc.
  return clean
}

function main() {
  const [inputPath, outputPath] = process.argv.slice(2)
  if (!inputPath) {
    console.error('Usage: node scripts/extract-pyqs.mjs <input.json> [out.json]')
    process.exit(1)
  }
  const paper = JSON.parse(readFileSync(inputPath, 'utf8'))
  const mapCfg = JSON.parse(readFileSync(new URL('../ingest/pyqs/chapter-map.json', import.meta.url), 'utf8'))
  const flagCfg = JSON.parse(readFileSync(new URL('../ingest/pyqs/flag-patterns.json', import.meta.url), 'utf8'))
  // Per-set overrides (flags-<set>.json): { "Q36": ["figure", "note"] } win over patterns.
  const flagOverrides = new Map()
  try {
    const overridePath = new URL(`../ingest/pyqs/flags-${paper.set}.json`, import.meta.url)
    if (existsSync(overridePath)) {
      for (const [qno, [kind, note]] of Object.entries(JSON.parse(readFileSync(overridePath, 'utf8')))) {
        flagOverrides.set(qno, [kind, note])
      }
    }
  } catch { /* no overrides for this set */ }

  const englishPages = paper.pages.filter((p) => p.t && !DEVANAGARI.test(p.t))
  // --ocr-clean: drop OCR junk lines (runs of '?' / near-zero letter content)
  // before question parsing. Never touches text pages of clean PDFs (flag off).
  const ocrClean = process.argv.includes('--ocr-clean')
  let droppedGarbage = 0
  const pageText = (t) => {
    const lines = t.split('\n')
    if (!ocrClean) return lines
    return lines.filter((l) => {
      const s = l.trim()
      // structural lines (question starts, bare sub-part markers) are never junk —
      // they carry the numbering even though they hold almost no letters
      const structural =
        /^\d{1,2}\.\s*\S/.test(s) ||
        /^\([A-Da-d][\)\.]\s*$/.test(s) ||
        /^\([ivx]+\)\s*$/i.test(s)
      if (structural) return true
      const qCount = (l.match(/\?/g) ?? []).length
      const letters = (l.match(/[A-Za-z]/g) ?? []).length
      const isJunk = qCount >= 4 || (letters < 3 && s.replace(/\s/g, '').length >= 3)
      if (isJunk) droppedGarbage++
      return !isJunk
    })
  }
  const text = englishPages.map((p) => cleanPage(pageText(p.t).join('\n'))).join('\n')
  const marksByQ = parseSectionMarks(text)
  // Case-bank mode (fixture "format": "case-bank"): CBSE case-study question
  // banks have no sections; each numbered case is one row worth case_marks (4).
  const isCaseBank = paper.format === 'case-bank'
  let questions = isCaseBank ? extractCaseBank(text) : extractQuestions(text)
  const questionsBeforeDedupe = questions.length
  const dedupeLog = []
  // dedupe ALWAYS runs — duplicate/phantom 'N.' blocks also occur in clean-text
  // papers (e.g. a mojibake twin of Q39 overwriting the real block's marks);
  // --ocr-clean only adds the junk-line filter upstream
  if (!isCaseBank) questions = dedupeQuestions(questions, dedupeLog)

  // Chapter mapping: weighted keyword hits (whole-word, case-insensitive,
  // occurrences counted; auto plural variants). Generic words (see GENERIC)
  // never make a chapter eligible on their own; a chapter needs at least one
  // distinctive hit to win. Ties stay unmapped (chapter_id null).
  const GENERIC = new Set(
    ['reaction', 'reactions', 'equation', 'equations', 'current', 'circuit', 'circuits', 'metal', 'metals', 'acid', 'acids', 'base', 'bases', 'salt', 'salts', 'environment', 'waste', 'producer', 'producers', 'consumer', 'consumers', 'energy', 'gas', 'resistance', 'magnetic', 'electric', 'cell', 'cells', 'light', 'solution', 'solutions', 'compound', 'power', 'effect', 'effects', 'process', 'change', 'changes', 'formation', 'properties', 'property', 'state', 'reduction', 'oxidation', 'electrolysis', 'salt', 'food']
  )
  function* keywordForms(kw) {
    yield kw
    if (!kw.endsWith('s')) yield kw + 's'
    if (kw.endsWith('y') && !kw.endsWith('ay') && !kw.endsWith('ey') && !kw.endsWith('oy')) yield kw.slice(0, -1) + 'ies'
  }
  function chapterScores(hay) {
    const scored = []
    for (const ch of mapCfg.chapters) {
      let score = 0
      let distinctive = false
      for (const kw of ch.keywords) {
        const weight = Math.max(2, kw.split(/\s+/).length)
        const generic = GENERIC.has(kw)
        for (const form of keywordForms(kw)) {
          const re = new RegExp(`\\b${form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi')
          const hits = hay.match(re)
          if (hits) {
            score += (generic ? 1 : weight) * hits.length
            if (!generic) distinctive = true
            break
          }
        }
      }
      if (distinctive && score > 0) scored.push({ number: ch.number, score })
    }
    return scored
  }
  const rows = []
  const marksInferred = []
  let mapped = 0
  // Last-resort marks for the 2026 format: when BOTH language variants lost
  // the printed digit, a SHORT option-list block ((A)/(B)/…) is always a
  // 1-mark MCQ/Assertion row in these papers. Logged, never silent.
  function inferMcqMarks(q2) {
    const flat = q2.lines.join(' ').replace(/\s+/g, ' ').trim()
    if (flat.length > 600 || !/\([A-Da-d]\)/.test(flat)) return null
    marksInferred.push(`Q${q2.no}`)
    return 1
  }
  for (const q of questions) {
    const body = finishQuestion(q)
    if (!body) continue
    // Marks: section-range map (pre-2026 papers) wins; otherwise, when the
    // paper prints marks against each question (2026 E2 format — no section
    // ranges at all), take the per-question printed marks; else null.
    const marks = isCaseBank
      ? (paper.case_marks ?? 4)
      : Object.keys(marksByQ).length
        ? (marksByQ[q.no] ?? null)
        : (extractQuestionMarks(q.lines) ??
          (q.marksAlt ? extractQuestionMarks(q.marksAlt) : null) ??
          inferMcqMarks(q, rows))
    // Newline-normalize: printed papers wrap lines mid-phrase, so a keyword
    // like "baking soda" can be split across a line break ("baking\nsoda").
    const scored = chapterScores(body.toLowerCase().replace(/\n/g, ' ')).sort((a, b) => b.score - a.score)
    const top = scored[0]
    // Fixture-level overrides (chapter_overrides: { "Q5": 13 }) for question-bank
    // rows whose keyword scores are distorted (doubled OCR text, cross-chapter
    // word collisions); documented in the REVIEW notes.
    let chapterNumber
    if (paper.chapter_overrides && Object.prototype.hasOwnProperty.call(paper.chapter_overrides, `Q${q.no}`)) {
      chapterNumber = paper.chapter_overrides[`Q${q.no}`]
    } else {
      chapterNumber = top && (scored.length === 1 || top.score >= scored[1].score * 1.15) ? top.number : null
    }
    if (chapterNumber !== null) mapped++
    // Auto-flag from shared patterns (first match wins) so downstream stages
    // (review renderer, insert archive rule) agree on per-question caveats.
    let flag = null
    let flagNote = null
    if (flagOverrides.has(`Q${q.no}`)) {
      ;[flag, flagNote] = flagOverrides.get(`Q${q.no}`)
    } else {
      // Match on whitespace-collapsed text: printed line wraps would otherwise
      // hide phrases like "entry of a\npositive charge" from literal-space patterns.
      const flat = body.replace(/\s+/g, ' ')
      for (const pat of flagCfg.patterns) {
        if (new RegExp(pat.match).test(flat)) {
          flag = pat.kind
          flagNote = pat.note
          break
        }
      }
    }
    rows.push({
      document_id: paper.document_id,
      paper_title: paper.title,
      year: paper.year,
      exam: `${paper.exam_label ?? 'Board Exam'} (set ${paper.set})`,
      question_no: `Q${q.no}`,
      marks,
      chapter_number: chapterNumber,
      chapter_score: top?.score ?? 0,
      runner_up_score: scored[1]?.score ?? 0,
      flag,
      flag_note: flagNote,
      question_text: body
    })
  }

  const stats = {
    paper: paper.title,
    year: paper.year,
    english_pages: englishPages.length,
    questions_found: questions.length,
    rows: rows.length,
    chapter_mapped: mapped,
    unmapped: rows.length - mapped,
    per_chapter: rows.reduce((m, r) => {
      if (r.chapter_number !== null) m[`ch${r.chapter_number}`] = (m[`ch${r.chapter_number}`] ?? 0) + 1
      return m
    }, {}),
    unmapped_questions: rows.filter((r) => r.chapter_number === null).map((r) => r.question_no),
    marks_total: rows.reduce((s, r) => s + (r.marks ?? 0), 0),
    marks_missing: rows.filter((r) => r.marks == null).length,
    marks_missing_nos: rows.filter((r) => r.marks == null).map((r) => r.question_no),
    marks_inferred: marksInferred,
    dropped_phantom_blocks: dedupeStats.phantoms,
    marks_map: Object.fromEntries(rows.map((r) => [r.question_no, r.marks])),
    question_nos: rows.map((r) => r.question_no),
    deduped: questionsBeforeDedupe - questions.length,
    dropped_garbage_lines: droppedGarbage,
    dedupe_log: dedupeLog
  }
  console.log(JSON.stringify(stats, null, 2))
  const out = { stats, rows }
  if (outputPath) writeFileSync(outputPath, JSON.stringify(out, null, 2))
}

// Pure helpers are exported so debug tools can import them; main() only runs
// when the script is invoked directly.
const invokedDirectly = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (invokedDirectly) main()
