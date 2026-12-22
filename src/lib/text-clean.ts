/**
 * Text hygiene for study content read back from the database (pure, shared).
 *
 * PDF text layers (NCERT/CBSE) leave deterministic debris in indexed chunks:
 * bullet glyphs extracted as a bare lowercase "n" at line starts, index-time
 * "[Section: …]" markers, non-breaking spaces, and escaped-newline debris.
 * Cleaning at READ time (rather than rewriting stored chunks) fixes every
 * consumer at once — tutor prompts, explanations, quizzes, practice papers —
 * without touching stored rows or the embeddings computed at index time.
 */
export function sanitizeChunkText(raw: string): string {
  if (!raw) return raw
  return (
    raw
      // Index-time markers like "[Section: CHAPTER 1]"
      .replace(/\[Section:[^\]]*\]/g, ' ')
      // Escaped-newline debris ("\n" as literal characters)
      .replace(/\\n/g, ' ')
      // Bullet glyphs that extracted as "n"/"·"/"•" at line starts
      // (e.g. "n milk is left at room temperature…" from a "• milk…" list)
      .replace(/(^|\n)\s*(?:n|·|•)\s+/g, '$1')
      // Non-breaking / narrow spaces → plain spaces
      .replace(/[\u00a0\u2007\u202f]/g, ' ')
      // Collapse whitespace runs but keep line structure for sentence splitting
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{2,}/g, '\n')
      .trim()
  )
}
