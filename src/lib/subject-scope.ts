import { cookies } from 'next/headers'

/**
 * Site-wide subject scope. The TopBar subject selector stores the student's
 * chosen subject in a cookie; every subject-scoped page (practice paper
 * builder, tutor, practice) falls back to it when the URL has no ?subject=,
 * so one selection changes the subject across the whole site — not just the
 * page it was made on. Cookie values are ALWAYS validated against the
 * section's enabled subjects before use (a stale id must never leak another
 * class's subject in).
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

/**
 * Server-side: pick the subject a subject-scoped page should render.
 * Order: explicit ?subject= param → sc_subject cookie → first enabled subject.
 * Anything not enabled for this student's section is ignored.
 */
export async function resolveDefaultSubjectId<T extends { id: string }>(
  subjects: T[],
  requested?: string | null
): Promise<string | null> {
  if (requested && subjects.some((s) => s.id === requested)) return requested
  const jar = await cookies()
  const cookieId = jar.get(SUBJECT_COOKIE)?.value
  if (cookieId && subjects.some((s) => s.id === cookieId)) return cookieId
  return subjects[0]?.id ?? null
}
