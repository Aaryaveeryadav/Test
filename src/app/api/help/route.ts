import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getProfile } from '@/lib/auth'
import type { Profile } from '@/lib/types'
import { createAdminClient } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/ratelimit'
import { chatText, OllamaError } from '@/lib/ai/ollama'
import { buildHelpSystemPrompt, buildHelpContext } from '@/lib/ai/help'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * Corner help companion — HOW-TO / navigation / troubleshooting chat for ALL
 * signed-in roles. Ephemeral by design: no chats are stored; nothing touches
 * the tutor answer pipeline or the approved-material RAG. Identity, school
 * and role context are injected server-side from the session only.
 */

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(800)
      })
    )
    .min(1)
    .max(12)
})

async function schoolExtras(profile: Profile): Promise<{ schoolName: string | null; isDemoSchool: boolean }> {
  if (!profile.school_id) return { schoolName: null, isDemoSchool: false }
  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('name, status, code')
    .eq('id', profile.school_id)
    .maybeSingle()
  const name = school ? `${school.name}${school.status === 'suspended' ? ' (suspended)' : ''}` : null
  const demo = Boolean(school && (school.code?.toUpperCase() === 'DEMO100' || /demo/i.test(school.name ?? '')))
  return { schoolName: name, isDemoSchool: demo }
}

export async function POST(req: NextRequest) {
  const profile = await getProfile()
  if (!profile) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  if (profile.status !== 'active') {
    return NextResponse.json({ error: 'Your account is not active.' }, { status: 403 })
  }

  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
  if (body.messages[body.messages.length - 1].role !== 'user') {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  // Fair use, fail-closed like the tutor (this is AI generation).
  const burst = await rateLimit(`help:${profile.id}`, 10, 300, { failClosed: true })
  const daily = await rateLimit(`help-day:${profile.id}`, 40, 86_400, { failClosed: true })
  if (!burst.ok || !daily.ok) {
    return NextResponse.json(
      { error: 'You are using the helper a lot right now — please try again a bit later.' },
      { status: 429 }
    )
  }

  const extras = await schoolExtras(profile)
  const system = buildHelpSystemPrompt(buildHelpContext(profile, extras))
  const history = body.messages.map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))

  try {
    const reply = await chatText([{ role: 'system', content: system }, ...history], { temperature: 0.5 })
    return NextResponse.json({ reply })
  } catch (err) {
    if (err instanceof OllamaError) {
      const status = err.status === 'overloaded' ? 429 : err.status === 'timeout' ? 504 : 503
      return NextResponse.json(
        { error: err.message, model_online: err.status !== 'offline' },
        { status }
      )
    }
    console.error('help_route_error', err)
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
