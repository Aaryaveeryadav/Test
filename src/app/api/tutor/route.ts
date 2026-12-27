import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getProfile } from '@/lib/auth'
import { getTutorScope } from '@/lib/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/ratelimit'
import { answerQuestion } from '@/lib/ai/tutor'
import { OllamaError } from '@/lib/ai/ollama'
import { findStoredAnswer, questionKey, saveStoredAnswer, renderStoredAnswer, storedCitationsForDb } from '@/lib/answer-store'

export const runtime = 'nodejs'
export const maxDuration = 300

/** Latest teacher review for a message / stored answer (drives student-facing labels). */
async function latestReview(
  admin: ReturnType<typeof createAdminClient>,
  target: { messageId?: string | null; answerKey?: string | null }
): Promise<{ verdict: string; label: string | null; correction?: string | null } | null> {
  if (target.messageId) {
    const { data } = await admin
      .from('teacher_reviews')
      .select('verdict, label, correction')
      .eq('message_id', target.messageId)
      .order('created_at', { ascending: false })
      .limit(1)
    const r = (data ?? [])[0]
    return r ? { verdict: r.verdict, label: r.label, correction: r.correction } : null
  }
  if (target.answerKey) {
    const { data } = await admin
      .from('teacher_reviews')
      .select('verdict, label, correction')
      .eq('answer_key', target.answerKey)
      .order('created_at', { ascending: false })
      .limit(1)
    const r = (data ?? [])[0]
    return r ? { verdict: r.verdict, label: r.label, correction: r.correction } : null
  }
  return null
}

const bodySchema = z.object({
  chat_id: z.string().uuid().nullish(),
  subject_id: z.string().uuid(),
  chapter_id: z.string().uuid().nullish(),
  message: z.string().min(2).max(2000)
})

/**
 * The ONLY AI endpoint. The browser talks to this backend; only this backend
 * talks to the local model. No cloud provider is involved anywhere.
 */
export async function POST(req: NextRequest) {
  const profile = await getProfile()
  if (!profile) {
    return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  }
  if (profile.role !== 'student') {
    return NextResponse.json({ error: 'Only students can use the tutor.' }, { status: 403 })
  }

  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  // ---- Fair-use limit for EVERY request (store hits included) --------------
  // Cached answers consume no model time but DO write chat messages and touch
  // the database; without this cap, replaying one cached question in a loop
  // would create unbounded writes. Fail closed when the limiter is down.
  const anyLimit = await rateLimit(
    `tutor:any:${profile.id}`,
    Number(process.env.TUTOR_HOURLY_LIMIT || 60),
    3600,
    { failClosed: true }
  )
  if (!anyLimit.ok) {
    return NextResponse.json(
      { error: 'You have used your fair-share of tutor requests for this hour. Please take a short break and try again.' },
      { status: 429 }
    )
  }

  const admin = createAdminClient()
  let chatId = body.chat_id ?? null
  let chatCreatedHere = false
  let scopeSubject = body.subject_id
  let scopeChapter = body.chapter_id ?? null

  if (chatId) {
    const { data: chat } = await admin
      .from('chats')
      .select('id, subject_id, chapter_id, student_id')
      .eq('id', chatId)
      .eq('student_id', profile.id)
      .maybeSingle()
    if (!chat) {
      return NextResponse.json({ error: 'Chat not found.' }, { status: 404 })
    }
    // Keep the whole chat in one scope to avoid mixing subjects mid-conversation.
    scopeSubject = chat.subject_id
    scopeChapter = chat.chapter_id
  }

  const scope = await getTutorScope(profile, scopeSubject, scopeChapter)
  if (!scope) {
    return NextResponse.json(
      { error: 'That subject or chapter is not enabled for you. Pick one of your enabled subjects from the selector.' },
      { status: 403 }
    )
  }

  if (!chatId) {
    const { data: chat, error } = await admin
      .from('chats')
      .insert({
        student_id: profile.id,
        school_id: profile.school_id!,
        subject_id: body.subject_id,
        chapter_id: body.chapter_id ?? null,
        title: body.message.slice(0, 80)
      })
      .select('id')
      .single()
    if (error || !chat) {
      return NextResponse.json({ error: 'Could not start the chat. Please try again.' }, { status: 500 })
    }
    chatId = chat.id
    chatCreatedHere = true
  }

  // Windowed history for follow-up questions.
  const { data: historyRows } = await admin
    .from('messages')
    .select('role, content')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: false })
    .limit(8)
  const history = (historyRows ?? [])
    .reverse()
    .map((r) => ({ role: r.role as 'user' | 'assistant', content: r.content }))

  // ---- Answer store (Upay-style) ------------------------------------------
  // A question whose answer is already recorded is served instantly from the
  // database — the GPU never has to wake up for it. Store hits skip the MODEL
  // limits below (no model time consumed) but remain capped by the per-student
  // hourly request limit above, which bounds database writes.
  const stored = await findStoredAnswer(admin, scopeSubject, body.message)
  if (stored && history.length === 0) {
    const content = renderStoredAnswer(stored)
    const review = await latestReview(admin, { answerKey: questionKey(scopeSubject, body.message) })
    const citations = storedCitationsForDb(stored)
    const { data: userMsg } = await admin
      .from('messages')
      .insert({ chat_id: chatId, role: 'user', content: body.message })
      .select('id, created_at')
      .single()
    const { data: assistantMsg } = await admin
      .from('messages')
      .insert({
        chat_id: chatId,
        role: 'assistant',
        content,
        mode: null,
        answer_case: 'covered',
        label: stored.status === 'verified' ? 'Verified answer store' : 'Answer store',
        concept: null,
        citations,
        diagram: null,
        needs_followup: false
      })
      .select('id, created_at')
      .single()
    await admin.from('chats').update({ last_message_at: new Date().toISOString() }).eq('id', chatId)
    return NextResponse.json({
      chat_id: chatId,
      user_message_id: userMsg?.id,
      from_store: true,
      // Partial store entries (written by the progressive first pass before the
      // background approaches finished) have EXACTLY one approach; solver
      // entries (2: solution + verification) and full entries are complete.
      more_pending: stored.approaches.length === 1,
      stored_status: stored.status,
      assistant: {
        id: assistantMsg?.id,
        chat_id: chatId,
        role: 'assistant',
        content,
        mode: null,
        answer_case: 'covered',
        label: stored.status === 'verified' ? 'Verified answer store' : 'Answer store',
        concept: null,
        citations,
        diagram: null,
        needs_followup: false,
        flag_status: 'none',
        created_at: assistantMsg?.created_at,
        review
      }
    })
  }

  // Rate limits protect the shared RTX 3050 model server (expensive model
  // generation only — store hits already returned above). Fail closed.
  const burst = await rateLimit(`tutor:burst:${profile.id}`, Number(process.env.TUTOR_BURST_LIMIT || 5), 300, { failClosed: true })
  const daily = await rateLimit(`tutor:daily:${profile.id}`, Number(process.env.TUTOR_DAILY_LIMIT || 30), 86_400, { failClosed: true })
  if (!burst.ok) {
    return NextResponse.json(
      { error: 'You are asking questions very quickly. Please wait a few minutes and try again.', model_online: true },
      { status: 429 }
    )
  }
  if (!daily.ok) {
    return NextResponse.json(
      {
        error: 'You have reached your fair-use limit for today. Please try again tomorrow or ask your teacher for offline practice.',
        model_online: true
      },
      { status: 429 }
    )
  }

  try {
    const result = await answerQuestion(
      {
        question: body.message,
        scope,
        history
      },
      // Leave ~15 s of headroom under the platform kill so a slow model fails
      // with a clear JSON message instead of an opaque gateway error.
      // 285 s: a COLD RTX 3050 spends ~40-70 s just loading llama3.1:8b before
      // the first token, and a full structured answer (RAG context + multi-
      // approach + quiz JSON, non-streaming) can run 60-120 s more — the old
      // 105 s budget made the FIRST question after idle time out intermittently.
      // keep_alive=30m keeps later questions fast within the same budget.
      { deadlineAt: Date.now() + 285_000 }
    )

    // Remember this answer so the next student asking the same question gets
    // it instantly. Only grounded, cited answers are stored — extension
    // answers and out-of-scope replies are never reused as grounded ones.
    if ((result.answer_case === 'covered' || result.answer_case === 'application') && result.approaches.length > 0) {
      try {
        await saveStoredAnswer(admin, {
          subjectId: scopeSubject,
          chapterId: scopeChapter,
          question: body.message,
          summary: result.summary || result.label,
          approaches: result.approaches,
          citations:
            result.answer_case === 'covered'
              ? result.citations.map((c) => ({
                  label: [c.source_title, c.chapter ?? '', c.page_number ? `p.${c.page_number}` : '', c.exam_year ? String(c.exam_year) : '']
                    .filter(Boolean)
                    .join(', ')
                }))
              : [],
          model: process.env.OLLAMA_CHAT_MODEL || 'local',
          status: 'drafted'
        })
      } catch {
        // Store save is best-effort; never block the answer.
      }
    }

    const { data: userMsg } = await admin
      .from('messages')
      .insert({ chat_id: chatId, role: 'user', content: body.message })
      .select('id, created_at')
      .single()
    const { data: assistantMsg } = await admin
      .from('messages')
      .insert({
        chat_id: chatId,
        role: 'assistant',
        content: result.answer_md,
        mode: null,
        answer_case: result.answer_case,
        label: result.label,
        concept: result.concept,
        citations: result.citations,
        diagram: result.diagram,
        needs_followup: result.needs_followup
      })
      .select('id, created_at')
      .single()
    await admin.from('chats').update({ last_message_at: new Date().toISOString() }).eq('id', chatId)

    return NextResponse.json({
      chat_id: chatId,
      user_message_id: userMsg?.id,
      more_pending: result.more_pending === true,
      assistant: {
        id: assistantMsg?.id,
        chat_id: chatId,
        role: 'assistant',
        content: result.answer_md,
        mode: null,
        answer_case: result.answer_case,
        label: result.label,
        concept: result.concept,
        citations: result.citations,
        diagram: result.diagram,
        needs_followup: result.needs_followup,
        flag_status: 'none',
        created_at: assistantMsg?.created_at,
        review: null
      }
    })
  } catch (err) {
    // Don't leave a "ghost" chat behind: when the model call fails before any
    // message is saved, the chat row would sit in the student's Recent
    // questions list showing only the question title and opening to an empty
    // page. Delete it when it was created by this request and is empty.
    if (chatCreatedHere && chatId) {
      try {
        const { count } = await admin
          .from('messages')
          .select('id', { count: 'exact', head: true })
          .eq('chat_id', chatId)
        if ((count ?? 0) === 0) await admin.from('chats').delete().eq('id', chatId)
      } catch {
        // Best-effort cleanup; never mask the original error.
      }
    }
    if (err instanceof OllamaError) {
      const status = err.status === 'overloaded' ? 429 : err.status === 'timeout' ? 504 : 503
      return NextResponse.json(
        { error: err.message, model_online: err.status !== 'offline' },
        { status }
      )
    }
    console.error('tutor_error', (err as Error).message)
    return NextResponse.json(
      { error: 'The tutor could not complete this request. Please rephrase and try again.' },
      { status: 500 }
    )
  }
}

/** Load an existing chat (student's own) for the client. */
export async function GET(req: NextRequest) {
  const profile = await getProfile()
  if (!profile || profile.role !== 'student') {
    return NextResponse.json({ error: 'Please sign in as a student.' }, { status: 401 })
  }
  const chatId = req.nextUrl.searchParams.get('chat_id')
  if (!chatId) return NextResponse.json({ error: 'Missing chat_id.' }, { status: 400 })
  const admin = createAdminClient()
  const { data: chat } = await admin
    .from('chats')
    .select('id, subject_id, chapter_id')
    .eq('id', chatId)
    .eq('student_id', profile.id)
    .maybeSingle()
  if (!chat) return NextResponse.json({ error: 'Chat not found.' }, { status: 404 })
  const { data: messages } = await admin
    .from('messages')
    .select('id, chat_id, role, content, mode, answer_case, label, concept, citations, diagram, needs_followup, flag_status, created_at')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: true })
    .limit(200)
  const ids = (messages ?? []).filter((m) => m.role === 'assistant').map((m) => m.id)
  const reviewMap = new Map<string, { verdict: string; label: string | null; correction?: string | null }>()
  if (ids.length > 0) {
    const { data: reviews } = await admin
      .from('teacher_reviews')
      .select('message_id, verdict, label, correction')
      .in('message_id', ids)
      .order('created_at', { ascending: false })
    for (const r of reviews ?? []) {
      if (r.message_id && !reviewMap.has(r.message_id)) reviewMap.set(r.message_id, { verdict: r.verdict, label: r.label, correction: r.correction })
    }
  }
  const withReviews = (messages ?? []).map((m) =>
    m.role === 'assistant' ? { ...m, review: reviewMap.get(m.id) ?? null } : m
  )
  return NextResponse.json({
    subject_id: chat.subject_id,
    chapter_id: chat.chapter_id,
    messages: withReviews
  })
}
