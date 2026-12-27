import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getProfile } from '@/lib/auth'
import { getTutorScope } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/ratelimit'
import { answerMoreApproaches } from '@/lib/ai/tutor'
import { OllamaError } from '@/lib/ai/ollama'
import { appendApproachesMd, countApproachesInMd } from '@/lib/answer-format'
import { findStoredAnswer, saveStoredAnswer } from '@/lib/answer-store'

export const runtime = 'nodejs'
export const maxDuration = 300

const bodySchema = z.object({
  chat_id: z.string().uuid(),
  message_id: z.string().uuid()
})

/**
 * Phase 2 of progressive delivery. The client calls this right AFTER showing
 * approach 1, so approaches 2..4 are generated while the student reads instead
 * of blocking the first answer.
 *
 * Cost guards (this endpoint CAN trigger model generation):
 * - the message must belong to the caller's own chat;
 * - a light hourly limiter bounds abuse;
 * - the answer store acts as the once-per-question gate: once it holds the
 *   complete set (or anything beyond the phase-1 partial), this returns the
 *   merged content WITHOUT generating again.
 */
export async function POST(req: NextRequest) {
  const profile = await getProfile()
  if (!profile) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  if (profile.role !== 'student') {
    return NextResponse.json({ error: 'Only students can use the tutor.' }, { status: 403 })
  }

  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  // Fair-use bound (cheap DB writes + potential model time), fail closed.
  const limiter = await rateLimit(`tutor:more:${profile.id}`, Number(process.env.TUTOR_HOURLY_LIMIT || 60), 3600, {
    failClosed: true
  })
  if (!limiter.ok) {
    return NextResponse.json({ error: 'Fair-use limit reached. Please take a short break.' }, { status: 429 })
  }

  const admin = createAdminClient()

  // The caller must own the chat; the message must live in it.
  const { data: chat } = await admin
    .from('chats')
    .select('id, student_id, subject_id, chapter_id')
    .eq('id', body.chat_id)
    .eq('student_id', profile.id)
    .maybeSingle()
  if (!chat) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 })

  const { data: message } = await admin
    .from('messages')
    .select('id, chat_id, role, content, created_at')
    .eq('id', body.message_id)
    .eq('chat_id', chat.id)
    .maybeSingle()
  if (!message || message.role !== 'assistant') {
    return NextResponse.json({ error: 'Message not found.' }, { status: 404 })
  }

  // The question this message answers = the user turn immediately before it.
  const { data: userMsg } = await admin
    .from('messages')
    .select('content, created_at')
    .eq('chat_id', chat.id)
    .eq('role', 'user')
    .lt('created_at', message.created_at)
    .order('created_at', { ascending: false })
    .limit(1)
  const question = userMsg?.[0]?.content?.trim()
  if (!question) {
    return NextResponse.json({ error: 'Original question not found for this answer.' }, { status: 400 })
  }

  const alreadyInMessage = countApproachesInMd(message.content ?? '')
  const stored = await findStoredAnswer(admin, chat.subject_id, question)
  const storedApproaches = stored?.approaches ?? []

  // Already complete (in the message or in the store) → merge from the store,
  // no model time at all.
  if (storedApproaches.length > 1 && storedApproaches.length > alreadyInMessage) {
    const merged = appendApproachesMd(
      message.content ?? '',
      storedApproaches.slice(alreadyInMessage),
      alreadyInMessage,
      stored?.summary ?? ''
    )
    await admin.from('messages').update({ content: merged }).eq('id', message.id)
    return NextResponse.json({ content: merged, approaches_count: storedApproaches.length, generated: false })
  }
  if (alreadyInMessage >= 4 || storedApproaches.length >= 4) {
    return NextResponse.json({ content: message.content, approaches_count: alreadyInMessage, generated: false })
  }
  // Need the phase-1 approach to continue from: prefer the store (structured),
  // fall back to the single approach already rendered in the message.
  const first = storedApproaches[0] ?? parseFirstApproachFromMd(message.content ?? '')
  if (!first) {
    return NextResponse.json({ content: message.content, approaches_count: alreadyInMessage, generated: false })
  }

  const scope = await getTutorScope(profile, chat.subject_id, chat.chapter_id)
  if (!scope) {
    return NextResponse.json({ error: 'That subject or chapter is not enabled for you.' }, { status: 403 })
  }

  try {
    const more = await answerMoreApproaches(
      { question, scope, history: [] },
      first,
      { deadlineAt: Date.now() + 240_000 }
    )
    if (more.approaches.length === 0) {
      return NextResponse.json({ content: message.content, approaches_count: alreadyInMessage, generated: false })
    }

    const merged = appendApproachesMd(message.content ?? '', more.approaches, alreadyInMessage, stored?.summary ?? '')
    await admin.from('messages').update({ content: merged }).eq('id', message.id)

    // Upgrade the shared answer store: the next student gets EVERYTHING instantly.
    if (stored) {
      try {
        await saveStoredAnswer(admin, {
          subjectId: chat.subject_id,
          chapterId: chat.chapter_id,
          question,
          summary: stored.summary,
          approaches: [...storedApproaches, ...more.approaches],
          citations: stored.citations,
          model: stored.model ?? (process.env.OLLAMA_CHAT_MODEL || 'local'),
          status: stored.status
        })
      } catch {
        // Store upgrade is best-effort; the student already has the merged answer.
      }
    } else {
      // Phase-1 answer was not storeable (no summary etc.) — store the merged set
      // only when we know enough to be useful; skip silently otherwise.
    }

    return NextResponse.json({
      content: merged,
      approaches_count: alreadyInMessage + more.approaches.length,
      generated: true
    })
  } catch (err) {
    if (err instanceof OllamaError) {
      const status = err.status === 'overloaded' ? 429 : err.status === 'timeout' ? 504 : 503
      return NextResponse.json({ error: err.message, model_online: err.status !== 'offline' }, { status })
    }
    console.error('tutor_more_approaches_error', (err as Error).message)
    return NextResponse.json({ error: 'Could not prepare the extra approaches right now.' }, { status: 500 })
  }
}

/**
 * Fallback parser: recover the ONE approach rendered by phase 1 from the
 * message markdown (same format the chat UI parses). Used only when the store
 * has no structured entry for this answer.
 */
function parseFirstApproachFromMd(content: string): { label: string; kind: 'explanation'; steps: string[]; answer: string } | null {
  const headingRe = /\*\*Approach (\d+) — (.+?)\*\* \*\((.+?)\)\*/
  const m = headingRe.exec(content)
  if (!m) return null
  const after = content.slice((m.index ?? 0) + m[0].length)
  const nextHeading = after.search(/\*\*Approach \d+ — /)
  const block = nextHeading >= 0 ? after.slice(0, nextHeading) : after
  const steps = block
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^\d+\.\s/.test(l))
    .map((l) => l.replace(/^\d+\.\s*/, '').trim())
    .filter(Boolean)
  const answerMatch = /\*\*Answer:\*\*\s*(.+)/.exec(block)
  const summaryMatch = /^\*\*(.+)\*\*\s*$/m.exec(content.split('**Approach')[0] ?? '')
  if (steps.length === 0) return null
  return {
    label: m[2].trim(),
    kind: 'explanation',
    steps,
    answer: answerMatch?.[1]?.trim() ?? summaryMatch?.[1]?.trim() ?? ''
  }
}
