import { cookies } from 'next/headers'
import { SUBJECT_COOKIE } from '@/lib/subject-scope'

/**
 * Server-side: pick the subject a subject-scoped page should render.
 * Order: explicit ?subject= param → sc_subject cookie → first enabled subject.
 * Anything not enabled for this student's section is ignored, so a stale or
 * foreign cookie value can never leak another class's subject in.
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
