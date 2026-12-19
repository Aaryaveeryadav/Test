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
  const renderPage = async (pageData: {
    getTextContent: (opts?: Record<string, unknown>) => Promise<{ items: { str?: string; hasEOL?: boolean }[] }>
  }) => {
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
  /^(chapter|chap|contents|foreword|preface|acknowledgements|acknowledgments|notes|answers?|glossary|index|bibliography)\b/i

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
    .replace(/\s+/g, ' ')
    .trim()
  title = title.length >= 4 && isLikelyChapterTitle(title)
    ? title.charAt(0).toUpperCase() + title.slice(1)
    : null
  return { number, title }
}

/**
 * Read the chapter number/title from the opener pages of a chapter PDF.
 * NCERT-style openers say "Chapter 1" with the title on the same or the next
 * line(s); other books often number headings ("1. Chemical Reactions…").
 */
export function chapterMetaFromPages(pages: string[]): ChapterMeta {
  const scan = Math.min(pages.length, 4)
  for (let p = 0; p < scan; p++) {
    const lines = pages[p].split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      const m = line.match(/^(?:chapter|chap)\.?\s*(\d{1,2})\b/i)
      if (m) {
        const number = parseInt(m[1], 10)
        // Title on the same line after the prefix?
        let title = cleanTitle(line)
        if (!isLikelyChapterTitle(title)) {
          title = ''
          // Otherwise the first plausible line below the "Chapter N" label.
          for (let j = i + 1; j < Math.min(lines.length, i + 9); j++) {
            const cand = lines[j].trim()
            if (!cand) continue
            if (isLikelyChapterTitle(cand)) {
              title = cand.replace(/[:.…\s]+$/, '').trim()
              break
            }
          }
        }
        return { number, title: title.length >= 4 ? title : null }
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
