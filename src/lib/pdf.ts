import 'server-only'

/**
 * PDF text extraction + topic-heading detection shared by the document
 * pipeline and the chapter-PDF upload (auto-fills topics + page count).
 */

export interface PdfExtractResult {
  pages: string[]
  numpages: number
}

/** Extract per-page text (pdf.js pagerender) so page numbers are preserved. */
export async function extractPdfPages(buffer: Buffer): Promise<PdfExtractResult> {
  const pages: string[] = []
  // pdf-parse bundles pdf.js v1.10, whose text items carry NO hasEOL marker —
  // naive concatenation would give one giant line per page and defeat every
  // line-based detector. Rebuild lines by grouping items on their Y transform.
  const renderPage = async (pageData: {
    getTextContent: (opts?: Record<string, unknown>) => Promise<{ items: Record<string, unknown>[] }>
  }) => {
    const content = await pageData.getTextContent({ normalizeWhitespace: true, disableCombineTextItems: false })
    type Item = { str?: string; transform?: number[]; width?: number }
    const items = (content.items as Item[]).filter((i) => typeof i.str === 'string' && i.str !== '')
    const lines: { y: number; parts: { x: number; w: number; s: string }[] }[] = []
    for (const it of items) {
      const t = it.transform ?? []
      const y = typeof t[5] === 'number' ? t[5] : 0
      const x = typeof t[4] === 'number' ? t[4] : 0
      const w = typeof it.width === 'number' && it.width > 0 ? it.width : 0
      const line = lines.find((l) => Math.abs(l.y - y) <= 2.5)
      if (line) line.parts.push({ x, w, s: it.str! })
      else lines.push({ y, parts: [{ x, w, s: it.str! }] })
    }
    // PDF y grows upward: highest y first = top-to-bottom reading order.
    lines.sort((a, b) => b.y - a.y)
    let text = ''
    for (const line of lines) {
      line.parts.sort((a, b) => a.x - b.x)
      let s = ''
      for (let i = 0; i < line.parts.length; i++) {
        const p = line.parts[i]!
        if (i > 0) {
          const prev = line.parts[i - 1]!
          const gap = p.x - (prev.x + prev.w)
          if (gap > 1 && !/\s$/.test(prev.s) && !/^\s/.test(p.s)) s += ' '
        }
        s += p.s
      }
      text += s.trimEnd() + '\n'
    }
    pages.push(text)
    return text
  }

  const pdfParse = (await import('pdf-parse/lib/pdf-parse.js')).default
  const result = await pdfParse(buffer, { pagerender: renderPage, max: 0 })
  return { pages, numpages: result.numpages || pages.length }
}

const MAX_TOPIC_WORDS = 12

function cleanTitle(line: string): string {
  return line
    .replace(/^\s*(chapter|unit|lesson|section|part|topic)\s*[\d.]+\s*[-–—:.]?\s*/i, '')
    .replace(/^\s*\d+(\.\d+)*\s*[-–—:.)]*\s*/, '')
    .replace(/[:.…\s]+$/, '')
    .trim()
}

/**
 * Conservative heading detector for school textbooks: numbered sections
 * ("1.2 Chemical Reactions"), ALL-CAPS headings and "Unit/Chapter/Lesson"
 * prefixed lines. Returns cleaned, de-duplicated titles (max 15).
 */
export function topicTitlesFromPages(pages: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const consider = (raw: string) => {
    const title = cleanTitle(raw)
    if (title.length < 4 || title.length > 90) return
    // Bare structural labels ("CHAPTER", "Unit 2") are not topics.
    if (/^(chapter|chap|unit|lesson|section|part|contents)\b\.?$/i.test(title)) return
    const words = title.split(/\s+/)
    if (words.length > MAX_TOPIC_WORDS) return
    if (/^(figure|fig\.|table|exercise|example|solution|intext|activity)\b/i.test(title)) return
    const key = title.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push(title)
  }

  for (const page of pages) {
    const lines = page.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      if (!line || line.length > 120) continue
      const next = (lines[i + 1] ?? '').trim()

      // "1.2 Title", "1.2.3 Title", "Chapter 2 Title", "Unit 3 — Title"
      if (/^\d+(\.\d+)*\s+\S/.test(line) || /^(chapter|unit|lesson|section)\s+\d+/i.test(line)) {
        const looksLikeHeading = next.length === 0 || next.length > 40 || /^\d+(\.\d+)*\s/.test(next)
        if (looksLikeHeading) consider(line)
        continue
      }
      // ALL-CAPS headings (at least 4 letters, mostly uppercase, no sentence punctuation)
      const letters = line.replace(/[^A-Za-z]/g, '')
      if (
        letters.length >= 4 &&
        line === line.toUpperCase() &&
        !/[.!?,]$/.test(line) &&
        line.split(/\s+/).length <= MAX_TOPIC_WORDS
      ) {
        consider(line)
      }
    }
    if (out.length >= 15) break
  }
  return out.slice(0, 15)
}

// ---------------------------------------------------------------------------
// Chapter metadata detection: figure out the chapter number/title straight
// from the PDF (chapter-opener pages) or the filename, so a chapter PDF can be
// uploaded without having to create the chapter row first.
// ---------------------------------------------------------------------------

export interface ChapterMeta {
  number: number | null
  title: string | null
}

const BAD_TITLE =
  /^(chapter|chap|contents|foreword|preface|acknowledgements|acknowledgments|notes|answers?|glossary|index|bibliography|read|solve|answer|choose|match|fill|write|state|define|name|complete|find|list|describe|explain)\b/i

/** Words that mark a filename stem as series/subject noise, not a chapter title. */
const FILENAME_NOISE = /\b(ncert|book|books|textbook|class|grade|std|pdf|download|free|edition|board)\b/gi
const FILENAME_GRADE = /\b(?:class|grade|std)\s*\d{1,2}\b/gi
const SUBJECT_WORDS =
  /^(science|social ?science|mathematics|maths|math|physics|chemistry|biology|english|hindi|sanskrit|history|geography|civics|economics|computer ?science|environmental ?science|evs|applied mathematics)$/i

function isLikelyChapterTitle(s: string): boolean {
  const t = s.trim()
  if (t.length < 4 || t.length > 90) return false
  if (/^\d+$/.test(t)) return false
  if (BAD_TITLE.test(t)) return false
  if (t.split(/\s+/).length > 14) return false
  return true
}

/** "ncert-book-class-10-science-chapter-1.pdf" → number 1 (title is a weak guess). */
export function chapterMetaFromFilename(name: string): ChapterMeta {
  const stem = name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  let number: number | null = null
  const numMatch =
    stem.match(/(?:chapter|chap|ch|pter|part)\s*(\d{1,2})\b/i) ??
    stem.match(/\b(\d{1,2})\s*$/)
  if (numMatch) {
    const n = parseInt(numMatch[1], 10)
    if (n >= 1 && n <= 30) number = n
  }
  let title: string | null = stem
    .replace(/(?:chapter|chap|ch|pter)\s*\d+/gi, '')
    .replace(FILENAME_GRADE, ' ')
    .replace(FILENAME_NOISE, ' ')
    .replace(/\b\d{1,2}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (title.length < 4 || SUBJECT_WORDS.test(title) || !isLikelyChapterTitle(title)) title = null
  else title = title.charAt(0).toUpperCase() + title.slice(1)
  return { number, title }
}

/**
 * Read the chapter number/title from the opener pages of a chapter PDF.
 * Handles: "Chapter 1 Chemical Reactions", "Chapter 1" with the title on the
 * following line(s) (NCERT openers often break the title across lines), and
 * "Chapter" / "1" split across two lines. The filename is the fallback.
 */
export function chapterMetaFromPages(pages: string[]): ChapterMeta {
  const scan = Math.min(pages.length, 4)
  for (let p = 0; p < scan; p++) {
    const lines = pages[p].split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      let number: number | null = null
      let titleStart = -1
      let sameLine = line

      const m = line.match(/^(?:chapter|chap)\.?\s*(\d{1,2})\b/i)
      if (m) {
        number = parseInt(m[1], 10)
        titleStart = i
        sameLine = line.slice(m[0].length)
      } else if (/^(?:chapter|chap)\.?\s*$/i.test(line)) {
        // "CHAPTER" alone; the number is often the next line by itself.
        let j = i + 1
        while (j < Math.min(lines.length, i + 4) && !lines[j].trim()) j++
        const numLine = (lines[j] ?? '').trim()
        if (/^\d{1,2}$/.test(numLine)) {
          number = parseInt(numLine, 10)
          titleStart = j
        }
      }

      if (number == null || titleStart < 0) continue

      // Title: remainder of the marker line first, then consecutive plausible
      // lines below (NCERT splits titles like "Chemical Reactions" /
      // "and Equations" across two lines).
      let title = cleanTitle(sameLine)
      if (!isLikelyChapterTitle(title)) {
        title = ''
        const collected: string[] = []
        for (let j = titleStart + 1; j < Math.min(lines.length, titleStart + 7); j++) {
          const cand = lines[j].trim()
          if (!cand) {
            if (collected.length > 0) break
            continue
          }
          if (!isLikelyChapterTitle(cand) || /^\d/.test(cand)) break
          collected.push(cand.replace(/[:.…\s]+$/, '').trim())
          if (collected.length >= 3) break
        }
        title = collected.join(' ')
      }
      return { number, title: title.length >= 4 ? title : null }
    }
  }
  // Last resort: a numbered opener line ("1 Chemical Reactions and
  // Equations") in the first two pages, kept conservative to avoid exercise
  // lists and page numbers. A single-word title ("1 Waves") is only accepted
  // when the line stands alone on the opener.
  for (let p = 0; p < Math.min(pages.length, 2); p++) {
    const lines = pages[p].split('\n')
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].trim().match(/^(\d{1,2})\.?\s+([A-Z].{4,60})$/)
      if (m) {
        const n = parseInt(m[1], 10)
        const title = cleanTitle(m[2])
        const wordCount = title.split(/\s+/).length
        const standsAlone = !(lines[i + 1] ?? '').trim()
        if (n >= 1 && n <= 30 && isLikelyChapterTitle(title) && (wordCount >= 2 || standsAlone)) {
          return { number: n, title }
        }
      }
    }
  }
  return { number: null, title: null }
}

/** Pages first, filename as fallback — the PDF text is authoritative. */
export function detectChapterMeta(pages: string[], filename: string): ChapterMeta {
  const fromPages = chapterMetaFromPages(pages)
  const fromFile = chapterMetaFromFilename(filename)
  return {
    number: fromPages.number ?? fromFile.number,
    title: fromPages.title ?? fromFile.title
  }
}
