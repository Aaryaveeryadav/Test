'use client'

import { useEffect, useRef, useState } from 'react'
import { MessageCircleQuestion, SendHorizonal, X } from 'lucide-react'

const COLLAPSED_KEY = 'sahayak:help-chat-collapsed'

interface HelpMsg {
  role: 'user' | 'assistant'
  content: string
}

const GREETING: HelpMsg = {
  role: 'assistant',
  content:
    "Hi! I'm the Sahayak helper. Ask me how to use this site — finding PYQs, saved questions, progress, why a pill says offline — and I'll walk you through it."
}

/**
 * Floating help chat (bottom-right corner) — available to EVERY signed-in
 * role. Platform how-to/troubleshooting only; syllabus questions are
 * redirected to the tutor page. Conversations are ephemeral (client-side
 * only, nothing stored server-side) and the model is the platform's local
 * Ollama model — no cloud service involved.
 *
 * Collapsible like the old voice companion: persisted in localStorage,
 * collapsed by default on small screens so it never blocks content.
 */
export function HelpChat() {
  const [collapsed, setCollapsed] = useState<boolean | null>(null)
  const [messages, setMessages] = useState<HelpMsg[]>([GREETING])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let stored: boolean | null = null
    try {
      stored = window.localStorage.getItem(COLLAPSED_KEY) === null ? null : window.localStorage.getItem(COLLAPSED_KEY) === '1'
    } catch {
      stored = null
    }
    const isSmall = window.matchMedia('(max-width: 640px)').matches
    setCollapsed(stored ?? isSmall)
  }, [])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages, sending])

  const toggle = () => {
    setCollapsed((c) => {
      const next = !c
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        // storage unavailable — the toggle still works for this session
      }
      return next
    })
  }

  async function send() {
    const text = input.trim()
    if (!text || sending) return
    const next = [...messages, { role: 'user' as const, content: text }]
    setMessages(next)
    setInput('')
    setSending(true)
    setError(null)
    try {
      const res = await fetch('/api/help', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: next.slice(-12).map((m) => ({ role: m.role, content: m.content })) })
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.error ?? 'The helper is unavailable right now — please try again in a moment.')
      } else if (data?.reply) {
        setMessages((cur) => [...cur, { role: 'assistant', content: String(data.reply) }])
      } else {
        setError('Empty response — please try again.')
      }
    } catch {
      setError('Network problem — please check your connection and try again.')
    } finally {
      setSending(false)
    }
  }

  if (collapsed === null) return null // hydration-safe: decide after mount

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label="Open the help chat"
        aria-expanded={false}
        className="fixed bottom-4 right-4 z-40 flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2.5 text-xs font-bold text-rose-600 shadow-card ring-1 ring-rose-200 transition-shadow hover:shadow-pop print:hidden"
      >
        <MessageCircleQuestion className="h-4 w-4" />
        Need help?
      </button>
    )
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-40 flex h-[min(460px,calc(100dvh-2rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl bg-white shadow-pop ring-1 ring-stone-200 print:hidden"
      role="dialog"
      aria-label="Help chat"
      data-help-chat-open="true"
    >
      <div className="flex items-center justify-between border-b border-stone-100 bg-rose-50/60 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageCircleQuestion className="h-4 w-4 text-rose-600" />
          <span className="text-sm font-bold text-stone-800">Need help?</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-stone-500 ring-1 ring-stone-200">
            how-to &amp; fixes
          </span>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label="Hide the help chat"
          className="rounded-full p-1 text-stone-400 transition-colors hover:bg-white hover:text-stone-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <p
              className={
                m.role === 'user'
                  ? 'max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-rose-600 px-3 py-2 text-sm leading-snug text-white'
                  : 'max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-stone-100 px-3 py-2 text-sm leading-snug text-stone-800'
              }
            >
              {m.content}
            </p>
          </div>
        ))}
        {sending ? (
          <div className="flex justify-start">
            <p className="rounded-2xl rounded-bl-sm bg-stone-100 px-3 py-2 text-sm text-stone-500">Thinking…</p>
          </div>
        ) : null}
        {error ? <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-snug text-amber-800 ring-1 ring-amber-200">{error}</p> : null}
      </div>

      <div className="border-t border-stone-100 p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
          className="flex items-end gap-2"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            rows={2}
            maxLength={800}
            placeholder="Ask how something works… (Enter to send)"
            className="flex-1 resize-none rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-800 placeholder:text-stone-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
            aria-label="Type your question for the help assistant"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send"
            className="rounded-xl bg-rose-600 p-2.5 text-white transition-colors hover:bg-rose-700 disabled:opacity-40"
          >
            <SendHorizonal className="h-4 w-4" />
          </button>
        </form>
        <p className="mt-1.5 text-[10px] leading-snug text-stone-400">
          Site how-to only — study questions belong to “Ask a question”. Answers come from the local AI model and can be wrong.
        </p>
      </div>
    </div>
  )
}
