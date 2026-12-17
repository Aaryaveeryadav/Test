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
