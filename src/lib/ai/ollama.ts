import 'server-only'

/**
 * Ollama adapter — the ONLY AI backend for this platform.
 * No hosted/cloud model is called anywhere in this codebase, and there is no
 * automatic cloud fallback by design. Swap the adapter (not the callers) to
 * change the model provider.
 */

const BASE_URL = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '')
const CHAT_MODEL = process.env.OLLAMA_CHAT_MODEL || 'llama3.1:8b'
const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text'
const MAX_CONCURRENT = Number(process.env.AI_MAX_CONCURRENT || 2)
// Optional "user:password" sent as HTTP Basic auth to reach the model server.
// Needed only when the Ollama tunnel is protected with ngrok --basic-auth (or
// an equivalent reverse-proxy rule). Empty/unset = no Authorization header.
const BASIC_AUTH = process.env.OLLAMA_BASIC_AUTH || ''

/**
 * Headers for every Ollama call. `ngrok-skip-browser-warning` is ignored by
 * Ollama/cloudflared but tells ngrok's free tier not to serve its interstitial
 * page to server-to-server requests — required when the model is reached
 * through an ngrok tunnel. When OLLAMA_BASIC_AUTH is set, a Basic
 * Authorization header is added so ngrok's basic-auth endpoint lets the
 * request through to Ollama.
 */
function ollamaHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'ngrok-skip-browser-warning': 'sahayak-tutor'
  }
  if (BASIC_AUTH) headers['authorization'] = `Basic ${Buffer.from(BASIC_AUTH, 'utf8').toString('base64')}`
  return headers
}

export type OllamaStatus = 'offline' | 'overloaded' | 'timeout' | 'error'

export class OllamaError extends Error {
  status: OllamaStatus
  constructor(message: string, status: OllamaStatus) {
    super(message)
    this.name = 'OllamaError'
    this.status = status
  }
}

function classify(err: unknown): OllamaError {
  const e = err as { code?: string; cause?: { code?: string }; name?: string; message?: string }
  const code = e?.code ?? e?.cause?.code
  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'EHOSTUNREACH') {
    return new OllamaError('The local tutor model is offline. No cloud fallback is used — please try again once the model server is running.', 'offline')
  }
  if (e?.name === 'TimeoutError' || code === 'ETIMEDOUT') {
    return new OllamaError('The local tutor model took too long to respond. Please try a shorter question.', 'timeout')
  }
  return new OllamaError(e?.message || 'The local tutor model returned an error.', 'error')
}

// --- Tiny concurrency limiter: protects a single RTX 3050 from overload ------
let active = 0
const waiters: Array<() => void> = []

async function acquireSlot(timeoutMs = 8000): Promise<boolean> {
  if (active < MAX_CONCURRENT) {
    active++
    return true
  }
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      const i = waiters.indexOf(fn)
      if (i >= 0) waiters.splice(i, 1)
      resolve(false)
    }, timeoutMs)
    const fn = () => {
      clearTimeout(timer)
      active++
      resolve(true)
    }
    waiters.push(fn)
  })
}

function releaseSlot() {
  active--
  const next = waiters.shift()
  if (next) next()
}

// --- Health ------------------------------------------------------------------

export async function ollamaHealth(timeoutMs = 2500): Promise<{ ok: boolean; models: string[] }> {
  try {
    const res = await fetch(`${BASE_URL}/api/tags`, { headers: ollamaHeaders(), signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return { ok: false, models: [] }
    const json = (await res.json()) as { models?: { name?: string }[] }
    return { ok: true, models: (json.models ?? []).map((m) => m?.name ?? '').filter(Boolean) }
  } catch {
    return { ok: false, models: [] }
  }
}

// --- Embeddings --------------------------------------------------------------

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return []
  if (!(await acquireSlot())) {
    throw new OllamaError('The tutor is busy right now — please try again in a few seconds.', 'overloaded')
  }
  try {
    const res = await fetch(`${BASE_URL}/api/embed`, {
      method: 'POST',
      headers: ollamaHeaders(),
      body: JSON.stringify({ model: EMBED_MODEL, input: texts, keep_alive: '30m' }),
      signal: AbortSignal.timeout(20_000)
    })
    if (!res.ok) throw new OllamaError(`Embedding failed (HTTP ${res.status}).`, 'error')
    const json = (await res.json()) as { embeddings?: number[][] }
    const embeddings = json.embeddings
    if (!Array.isArray(embeddings) || embeddings.length !== texts.length) {
      throw new OllamaError('Embedding model returned an unexpected response.', 'error')
    }
    return embeddings
  } catch (err) {
    if (err instanceof OllamaError) throw err
    throw classify(err)
  } finally {
    releaseSlot()
  }
}

export async function embedText(text: string): Promise<number[]> {
  return (await embedTexts([text]))[0]
}

// --- Chat (JSON mode) --------------------------------------------------------

function extractJsonObject(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>
      } catch {
        /* fall through */
      }
    }
    throw new OllamaError('The tutor model returned an unreadable response. Please rephrase and try again.', 'error')
  }
}

export async function chatJson(
  system: string,
  user: string,
  opts?: { temperature?: number; timeoutMs?: number; numPredict?: number }
): Promise<Record<string, unknown>> {
  if (!(await acquireSlot())) {
    throw new OllamaError('The tutor is busy right now — please try again in a few seconds.', 'overloaded')
  }
  // Output-token ceiling: bounds a runaway structured answer (four approaches +
  // diagram JSON) instead of letting it stream until the serverless deadline.
  // Override with AI_NUM_PREDICT; tuned alongside scripts/tutor-prompt.json.
  const numPredict = opts?.numPredict ?? Number(process.env.AI_NUM_PREDICT || 1536)
  try {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: ollamaHeaders(),
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ],
        stream: false,
        format: 'json',
        keep_alive: '30m',
        options: {
          temperature: opts?.temperature ?? 0.2,
          num_ctx: 8192,
          num_predict: numPredict
        }
      }),
      signal: AbortSignal.timeout(opts?.timeoutMs ?? 120_000)
    })
    if (!res.ok) {
      throw new OllamaError(`Tutor model error (HTTP ${res.status}).`, res.status === 429 ? 'overloaded' : 'error')
    }
    const json = (await res.json()) as { message?: { content?: string } }
    const content = json?.message?.content ?? ''
    return extractJsonObject(content)
  } catch (err) {
    if (err instanceof OllamaError) throw err
    throw classify(err)
  } finally {
    releaseSlot()
  }
}

export const modelInfo = () => ({ baseUrl: BASE_URL, chatModel: CHAT_MODEL, embedModel: EMBED_MODEL })

/**
 * Multi-turn plain-text chat (no JSON format constraint) — used by the
 * corner help companion. Same slot/concurrency discipline as chatJson.
 */
export async function chatText(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  opts?: { temperature?: number; timeoutMs?: number }
): Promise<string> {
  if (!(await acquireSlot())) {
    throw new OllamaError('The helper is busy right now — please try again in a few seconds.', 'overloaded')
  }
  try {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: ollamaHeaders(),
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages,
        stream: false,
        keep_alive: '30m',
        options: { temperature: opts?.temperature ?? 0.5, num_ctx: 8192 }
      }),
      signal: AbortSignal.timeout(opts?.timeoutMs ?? 90_000)
    })
    if (!res.ok) {
      throw new OllamaError(`Model error (HTTP ${res.status}).`, res.status === 429 ? 'overloaded' : 'error')
    }
    const json = (await res.json()) as { message?: { content?: string } }
    const content = (json?.message?.content ?? '').trim()
    if (!content) throw new OllamaError('The model returned an empty response. Please try again.', 'error')
    return content
  } catch (err) {
    if (err instanceof OllamaError) throw err
    throw classify(err)
  } finally {
    releaseSlot()
  }
}


// --- Warm-up -------------------------------------------------------------------

/**
 * Ask Ollama to load the chat model into memory and keep it resident for 30
 * minutes (an empty-prompt generate call only loads the model — no tokens are
 * produced). Fired in the background after a successful health check so the
 * FIRST question of a session doesn't pay the cold-load penalty on the GPU,
 * which is what makes it run into the serverless time limit.
 */
export async function warmChatModel(timeoutMs = 120_000): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/generate`, {
      method: 'POST',
      headers: ollamaHeaders(),
      body: JSON.stringify({ model: CHAT_MODEL, keep_alive: '30m', stream: false }),
      signal: AbortSignal.timeout(timeoutMs)
    })
    return res.ok
  } catch {
    return false
  }
}
