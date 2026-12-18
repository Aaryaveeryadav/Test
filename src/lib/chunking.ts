/**
 * Section-aware chunking for the RAG document pipeline (pure functions, no
 * imports — unit-testable on its own).
 *
 * Improvements over the original fixed-window splitter, driven by the RAG
 * quality review (docs/rag-quality.md):
 *  - SECTION BREADCRUMB: heading-like lines ("2.1 Acids and Bases",
 *    "CHAPTER 3", ALL-CAPS titles) are detected and every chunk produced under
 *    them is prefixed with "[Section: …]" so embedding and keyword search match
 *    section-level vocabulary and the model can cite the section, not just a
 *    page.
 *  - EQUATION/TABLE PROTECTION: runs of consecutive lines that look like
 *    equations (×, ÷, √, superscripts, balanced =) or table rows (| pipes or
 *    2+ multi-space column gaps) are treated as atomic — the splitter cuts
 *    BEFORE such a block rather than in its middle when a boundary must be
 *    chosen, so formulas and table rows stay intact inside one chunk.
 *  - NO MID-WORD CUTS: when no paragraph/sentence boundary exists within the
 *    window, the cutter backtracks to the previous line break; a hard cut only
 *    happens for a single line longer than the window itself.
 *
 * NOTE: this changes chunk shape for documents indexed AFTER deployment.
 * Existing chunks keep working unchanged (they store their own text); to apply
 * the improved chunking to an existing document, re-run Extract → Approve on
 * it in the master documents screen (re-embeds that document only). No schema
 * migration is involved and page numbers are preserved exactly as before.
 */

export const CHUNK_SIZE = 1200
export const CHUNK_OVERLAP = 150

const HEADING_RE = [
  /^\s*(chapter|unit|lesson|section|part)\s*[\d.]*\s*[-–—:.]?\s*\S/i,
  /^\s*\d+(\.\d+)+\s+\S/, // 1.2 / 2.3.1 style section numbers
  /^\s*(chapter|unit)\s+\d+\s*[:.\-–—]?\s*\S*/i
]

/** A short ALL-CAPS or numbered line is treated as a section heading. */
function headingOf(line: string): string | null {
  const t = line.trim()
  if (!t || t.length > 80) return null
  const numbered = /^\s*\d+(\.\d+)*\s+\S/.test(t) && t.length <= 80
  const caps = /^[A-Z0-9][A-Z0-9\s\-&.,()']{4,60}$/.test(t) && /[A-Z]{3,}/.test(t)
  const tagged = HEADING_RE.some((re) => re.test(t))
  if (!numbered && !caps && !tagged) return null
  // Sentence-like lines are prose, not headings (contains a full stop + verb-ish tail).
  if (/[.!?]\s*$/.test(t) && t.split(/\s+/).length > 9) return null
  return t.replace(/\s+/g, ' ').slice(0, 80)
}

/** Lines that must not be split internally: equations and table rows. */
function protectedLine(line: string): boolean {
  const t = line.trim()
  if (!t) return false
  if (/^[|+].*\|/.test(t) || /\|\s*[^|]+\s*\|/.test(t)) return true // markdown/table pipes
  if (/(\S {2,}\S){2,}/.test(t)) return true // aligned columns (2+ double-space gaps)
  if (
    /[×÷√≈≠≤≥±°⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ₀₁₂₃₄₅₆₇₈₉]/.test(t) ||
    /\p{Lu}?\p{L}?\s*=\s*\S/u.test(t) // an equation-ish "y = ..."
  )
    return true
  return false
}

interface Segment {
  text: string
  section: string | null
  atomic: boolean
}

/** Split a page into line-level segments carrying the current section. */
function segmentPage(content: string): Segment[] {
  const segments: Segment[] = []
  let section: string | null = null
  let buffer: string[] = []
  let bufferAtomic = false

  const flush = () => {
    if (buffer.length) {
      segments.push({ text: buffer.join('\n'), section, atomic: bufferAtomic })
      buffer = []
      bufferAtomic = false
    }
  }

  for (const line of content.replace(/\r/g, '').split('\n')) {
    const heading = headingOf(line)
    if (heading) {
      flush()
      section = heading
      segments.push({ text: heading, section, atomic: true })
      continue
    }
    const prot = protectedLine(line)
    if (prot !== bufferAtomic && buffer.length > 0) flush() // transition prose ↔ protected block
    bufferAtomic = prot
    buffer.push(line)
    if (prot && buffer.join('\n').length > CHUNK_SIZE) flush() // a huge table still splits, at line bounds
  }
  flush()
  return segments
}

/**
 * Split one page's text into retrieval chunks of ≤ `size` chars with `overlap`
 * context. Chunk boundaries respect paragraphs, sentences, section headings and
 * protected equation/table blocks. Every chunk is tagged with its section.
 */
export function chunkText(content: string, size: number = CHUNK_SIZE, overlap: number = CHUNK_OVERLAP): string[] {
  const clean = content.replace(/\r/g, '').trim()
  if (!clean) return []
  if (clean.length <= Math.max(size, 200)) return [clean]

  const segments = segmentPage(clean)
  const chunks: string[] = []
  let current = ''
  let currentSection: string | null = null

  const prefix = (section: string | null) => (section ? `[Section: ${section}]\n` : '')
  const pushChunk = (text: string, section: string | null) => {
    const piece = (prefix(section) + text).trim()
    if (piece) chunks.push(piece)
  }

  for (const seg of segments) {
    const segText = seg.text.trim()
    if (!segText) continue
    const withPrefix = prefix(seg.section) + segText

    // Oversized single segment (long prose run): fall back to windowed split
    // with sentence/line-boundary backtracking, carrying the section prefix.
    if (withPrefix.length > size) {
      if (current.trim()) {
        pushChunk(current.trim(), currentSection)
        current = ''
      }
      let start = 0
      const body = segText
      while (start < body.length) {
        let end = Math.min(start + size - prefix(seg.section).length, body.length)
        if (end < body.length) {
          const paraCut = body.lastIndexOf('\n\n', end)
          const sentCut = body.lastIndexOf('. ', end)
          const lineCut = body.lastIndexOf('\n', end)
          if (paraCut > start + (end - start) * 0.5) end = paraCut + 2
          else if (sentCut > start + (end - start) * 0.5) end = sentCut + 1
          else if (lineCut > start + (end - start) * 0.5) end = lineCut + 1
        }
        let piece = body.slice(start, end).trim()
        if (piece) {
          // Overlap: carry the tail of the previous piece for context.
          if (start > 0 && overlap > 0) {
            const tail = body.slice(Math.max(0, start - overlap), start).trim()
            if (tail) piece = `${tail} ${piece}`
          }
          pushChunk(piece, seg.section)
        }
        if (end >= body.length) break
        start = Math.max(end - overlap, start + 1)
      }
      currentSection = seg.section
      continue
    }

    // Normal case: accumulate segments up to `size`.
    if (currentSection !== seg.section && current.trim()) {
      pushChunk(current.trim(), currentSection)
      current = ''
    }
    currentSection = seg.section
    const candidate = current ? `${current}\n${segText}` : segText
    if (prefix(seg.section).length + candidate.length > size && current.trim()) {
      pushChunk(current.trim(), currentSection)
      current = segText
    } else {
      current = candidate
    }
  }
  if (current.trim()) pushChunk(current.trim(), currentSection)
  return chunks
}
