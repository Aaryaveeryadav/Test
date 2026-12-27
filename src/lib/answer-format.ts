/**
 * Pure answer-formatting helpers shared by the tutor, the answer store and the
 * tests. NO imports beyond types — must stay runnable under
 * `node --experimental-strip-types` for scripts/eval/validate-progressive-answer.ts.
 */

export type ApproachKind = 'derivation' | 'explanation' | 'verification' | 'analogy'

export interface StoredApproach {
  label: string
  kind: ApproachKind
  steps: string[]
  answer: string
}

export const KIND_TITLE: Record<ApproachKind, string> = {
  derivation: 'Method',
  explanation: 'Explanation',
  verification: 'Verification',
  analogy: 'Analogy'
}

/** Heading format used by the chat UI's parseApproachSections — keep in sync. */
export function approachHeading(index: number, a: StoredApproach): string {
  return `**Approach ${index} — ${a.label}** *(${KIND_TITLE[a.kind] ?? 'Method'})*`
}

/** Renders approaches as tutor-style markdown: Approach 1..N with numbered steps. */
export function renderApproachesMarkdown(
  summary: string,
  approaches: StoredApproach[],
  citationLabels: string[]
): string {
  const parts: string[] = []
  if (summary) parts.push(`**${summary}**`)
  approaches.forEach((a, i) => {
    parts.push(`\n${approachHeading(i + 1, a)}\n`)
    a.steps.forEach((s, j) => parts.push(`${j + 1}. ${s}`))
    if (a.answer && a.answer !== summary) parts.push(`\n**Answer:** ${a.answer}`)
  })
  if (citationLabels.length > 0) {
    parts.push('\n---')
    parts.push(citationLabels.map((label, i) => `[${i + 1}] ${label}`).join(' · '))
  }
  return parts.join('\n')
}

/**
 * Append later approaches to an ALREADY-RENDERED answer markdown (progressive
 * delivery: the first approach was shown immediately, approaches 2..N were
 * generated in the background and must now merge into the same message).
 *
 * - Numbering continues from `startIndex` (the number of approaches already present).
 * - The citation tail ("---" followed by "[1] …" lines) stays at the very end.
 * - The output is parseable by the chat UI's parseApproachSections regex.
 */
export function appendApproachesMd(
  content: string,
  newApproaches: StoredApproach[],
  startIndex: number,
  summary = ''
): string {
  if (newApproaches.length === 0) return content
  const blocks = newApproaches.map((a, i) => {
    // startIndex = number of approaches ALREADY rendered → the first new one is startIndex+1
    const n = startIndex + 1 + i
    const lines: string[] = [`\n${approachHeading(n, a)}`]
    a.steps.forEach((s, j) => lines.push(`${j + 1}. ${s}`))
    if (a.answer && a.answer !== summary) lines.push(`\n**Answer:** ${a.answer}`)
    return lines.join('\n')
  })

  // The citation tail is the LAST "---" line followed by "[N] …" citation
  // lines. New approach blocks go BEFORE it so citations remain the footer.
  const tailMatch = /\n---\n(?=\[\d+\]\s)/.exec(content)
  if (tailMatch) {
    const at = tailMatch.index
    return content.slice(0, at) + '\n' + blocks.join('\n') + content.slice(at)
  }
  return content + '\n' + blocks.join('\n')
}

/** Count approach headings already present in a rendered answer. */
export function countApproachesInMd(content: string): number {
  const re = /\*\*Approach (\d+) — /g
  let last = 0
  for (const m of content.matchAll(re)) last = Math.max(last, Number(m[1]))
  return last
}
