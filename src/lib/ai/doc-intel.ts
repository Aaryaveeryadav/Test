import 'server-only'
import { chatJson } from '@/lib/ai/ollama'
import { topicTitlesFromPages } from '@/lib/pdf'

/**
 * Document intelligence: on every PDF upload/extract, identify the document's
 * NAME (title), PAGES count (already stored per page), TOPIC/section list,
 * chapter mapping and — for PYQ papers — the individual questions, using the
 * local model (Ollama, JSON mode). Everything is stored on the document row
 * (`documents.ai_meta`, migration 13) so the master review screen can show it
 * and a teacher can confirm it before anything enters the curriculum.
 *
 * Two layers, both offline-safe:
 *  - heuristic (always): heading detection, first-line title, PYQ question
 *    regex — works with the model asleep.
 *  - AI (best-effort): one JSON-mode call with a compact excerpt; on any
 *    failure the heuristic result is used and `source` says which layer ran.
 * This function NEVER throws — a broken model must not fail an upload.
 */

export interface DocIntelligence {
  title: string | null
  chapter_number: number | null
  chapter_title: string | null
  subject_guess: string | null
  topics: string[]
  key_terms: string[]
  suggested_questions: { question_no: string; text: string }[]
  source: 'ai' | 'heuristic'
  model: string | null
  generated_at: string
  notes: string | null
}

const MAX_QUESTIONS = 25

function heuristicTitle(pages: string[]): string | null {
  for (const page of pages.slice(0, 2)) {
    for (const line of (page ?? '').split('\n')) {
      const t = line.trim()
      // A short, heading-ish, non-numbered line near the top is the title.
      if (t.length >= 6 && t.length <= 90 && !/^\d+(\.\d+)*\s/.test(t) && !/^(page|fig|figure|table)\b/i.test(t)) {
        return t.replace(/\s+/g, ' ')
      }
    }
  }
  return null
}

function heuristicQuestions(pages: string[]): { question_no: string; text: string }[] {
  const out: { question_no: string; text: string }[] = []
  for (const page of pages) {
    const text = (page ?? '').replace(/\r/g, '')
    for (const m of text.matchAll(/(?:^|\n)\s*(?:Q(?:ues|uestion)?\.?\s*)?(\d{1,3})\s*[\.\)\:]\s+([^\n]{20,400})/g)) {
      const no = m[1]
      const text2 = m[2].trim()
      if (out.some((q) => q.question_no === no)) continue
      out.push({ question_no: no, text: text2 })
      if (out.length >= MAX_QUESTIONS) return out
    }
  }
  return out
}

function heuristic(pages: string[], kind: string, knownChapterTitle: string | null): DocIntelligence {
  return {
    title: heuristicTitle(pages),
    chapter_number: null,
    chapter_title: knownChapterTitle,
    subject_guess: null,
    topics: topicTitlesFromPages(pages),
    key_terms: [],
    suggested_questions: kind === 'pyq' ? heuristicQuestions(pages) : [],
    source: 'heuristic',
    model: null,
    generated_at: new Date().toISOString(),
    notes: 'Extracted with built-in heading/question detection (local model unavailable or call failed).'
  }
}

const INTEL_SYSTEM = `You analyse school textbook/PYQ PDF text for an Indian school study platform. Output ONLY one JSON object with exactly these keys:
{"document_title": "the book/paper title as printed", "chapter_number": null, "chapter_title": "chapter title if visible", "subject_guess": "Science|Mathematics|Physics|Chemistry|Biology|English|Hindi|Social Science or null", "topics": ["section/topic heading", "..."], "key_terms": ["important term", "..."], "suggested_questions": [{"question_no": "1", "text": "question text"}]}
Rules: topics = the section/heading list of THIS document only, in order, max 25, no page numbers, no duplicates. suggested_questions only if the document is a question paper: max 25 questions, question_no as printed, text cleaned of page artefacts. Use null for anything not visible. Never invent content that is not in the excerpt.`

function buildExcerpt(pages: string[]): string {
  const headingLines: string[] = []
  for (const page of pages) {
    for (const line of (page ?? '').split('\n')) {
      const t = line.trim()
      if (t.length >= 6 && t.length <= 80 && (/^\d+(\.\d+)+\s+\S/.test(t) || /^[A-Z0-9][A-Z0-9\s\-&.,()']{4,60}$/.test(t))) {
        headingLines.push(t)
      }
    }
  }
  const firstPages = pages.slice(0, 3).join('\n').slice(0, 4200)
  const headings = [...new Set(headingLines)].slice(0, 60).join('\n')
  return `DOCUMENT EXCERPT (first pages):\n${firstPages}\n\nDETECTED HEADING-LIKE LINES:\n${headings || '(none)'}`
}

export async function extractDocumentIntelligence(opts: {
  pages: string[]
  kind: string
  knownChapterTitle?: string | null
  subjectName?: string | null
  timeoutMs?: number
}): Promise<DocIntelligence> {
  const fallback = heuristic(opts.pages, opts.kind, opts.knownChapterTitle ?? null)
  // Scanned / image-only PDFs have no text layer — there is nothing for the
  // model to analyse, so skip the (slow) AI call entirely.
  const totalChars = opts.pages.reduce((sum, p) => sum + (p?.length ?? 0), 0)
  if (totalChars < 200) {
    return { ...fallback, notes: 'No text layer detected (scanned or image-only PDF) — AI analysis skipped.' }
  }
  try {
    const parsed = await chatJson(
      INTEL_SYSTEM,
      buildExcerpt(opts.pages),
      { temperature: 0.2, timeoutMs: opts.timeoutMs ?? 90_000 }
    )
    const src = typeof parsed.document_title === 'string' ? parsed.document_title.trim().slice(0, 160) : ''
    const rawTopics = Array.isArray(parsed.topics) ? parsed.topics.map((t) => String(t).trim().slice(0, 120)).filter(Boolean) : []
    const rawQuestions = Array.isArray(parsed.suggested_questions)
      ? parsed.suggested_questions
          .slice(0, MAX_QUESTIONS)
          .map((q) => ({ question_no: String((q as Record<string, unknown>)?.question_no ?? '').slice(0, 12), text: String((q as Record<string, unknown>)?.text ?? '').trim().slice(0, 600) }))
          .filter((q) => q.text)
      : []
    const chapterNumber = Number(parsed.chapter_number)
    const topics = rawTopics.length > 0 ? [...new Set(rawTopics)].slice(0, 25) : fallback.topics
    return {
      title: src || fallback.title,
      chapter_number: Number.isFinite(chapterNumber) && chapterNumber > 0 ? Math.floor(chapterNumber) : null,
      chapter_title: typeof parsed.chapter_title === 'string' && parsed.chapter_title.trim() ? parsed.chapter_title.trim().slice(0, 160) : fallback.chapter_title,
      subject_guess: typeof parsed.subject_guess === 'string' && parsed.subject_guess.trim() ? parsed.subject_guess.trim().slice(0, 40) : null,
      topics,
      key_terms: Array.isArray(parsed.key_terms) ? [...new Set(parsed.key_terms.map((t) => String(t).trim().slice(0, 60)).filter(Boolean))].slice(0, 20) : [],
      suggested_questions: opts.kind === 'pyq' ? (rawQuestions.length > 0 ? rawQuestions : fallback.suggested_questions) : [],
      source: 'ai',
      model: null, // filled by the caller if needed; chatJson hides the model name by design
      generated_at: new Date().toISOString(),
      notes: rawTopics.length > 0 || rawQuestions.length > 0 ? null : 'Model responded but found nothing structured — heuristic topics kept.'
    }
  } catch (err) {
    console.error('doc_intelligence_ai_failed', (err as Error).message)
    return fallback
  }
}
