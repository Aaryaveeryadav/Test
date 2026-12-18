import { NextResponse } from 'next/server'
import { getProfile } from '@/lib/auth'
import { recalculateStudentPlans } from '@/lib/exam-prep-data'

export const runtime = 'nodejs'

/**
 * Idempotent rollover: marks past planned days as missed and regenerates the
 * remaining schedule with the student's latest evidence. Called once on mount
 * from the exam-prep page (server components cannot write). Own data only —
 * the profile comes from the session, never from the request body.
 */
export async function POST(request: Request) {
  const profile = await getProfile()
  if (!profile || profile.role !== 'student') {
    return NextResponse.json({ error: 'Please sign in as a student.' }, { status: 401 })
  }
  let subjectId: string | undefined
  try {
    const body = (await request.json()) as { subjectId?: string }
    if (typeof body.subjectId === 'string' && /^[0-9a-f-]{36}$/i.test(body.subjectId)) subjectId = body.subjectId
  } catch {
    // no body — recalc all active plans
  }
  const updated = await recalculateStudentPlans(profile.id, subjectId)
  return NextResponse.json({ ok: true, plans_updated: updated })
}
