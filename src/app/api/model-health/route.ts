import { after } from 'next/server'
import { NextResponse } from 'next/server'
import { getProfile } from '@/lib/auth'
import { ollamaHealth, warmChatModel, modelInfo } from '@/lib/ai/ollama'

export const runtime = 'nodejs'

/** Liveness of the local tutor model — shown in the study interface header. */
export async function GET() {
  const profile = await getProfile()
  if (!profile) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  const health = await ollamaHealth()
  const info = modelInfo()
  if (health.ok) {
    // Background warm-up: ask Ollama to load the chat model and keep it
    // resident for 30 minutes. Runs AFTER this response returns, so the health
    // pill stays instant while the GPU starts loading before the first real
    // question — the first answer of a session is therefore much less likely
    // to run into the serverless time limit.
    after(() => warmChatModel())
  }
  return NextResponse.json({
    ok: health.ok,
    models: health.models,
    chat_model: info.chatModel,
    embed_model: info.embedModel,
    note: 'Local model only — no cloud AI fallback exists in this platform.'
  })
}
