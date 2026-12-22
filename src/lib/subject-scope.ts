/**
 * Site-wide subject scope — CLIENT-SAFE helpers (no next/headers here: this
 * module is imported by 'use client' components; importing next/headers in a
 * client bundle breaks the production build).
 *
 * The TopBar subject selector stores the student's chosen subject in a cookie;
 * every subject-scoped page (practice paper builder, tutor, practice) falls
 * back to it when the URL has no ?subject=, so one selection changes the
 * subject across the whole site — not just the page it was made on. Cookie
 * values are ALWAYS validated against the section's enabled subjects before
 * use (see resolveDefaultSubjectId in subject-scope-server.ts).
 */
export const SUBJECT_COOKIE = 'sc_subject'

/** Client-side: persist the chosen subject (TopBar selector). */
export function writeSubjectCookie(id: string) {
  if (typeof document === 'undefined') return
  document.cookie = `${SUBJECT_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax`
}

/** Client-side: read the raw cookie value (TopBar initial state). */
export function readSubjectCookie(): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${SUBJECT_COOKIE}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}
