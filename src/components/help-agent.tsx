'use client'

import { useEffect, useRef, useState } from 'react'
import { CircleHelp, X } from 'lucide-react'

const COLLAPSED_KEY = 'sahayak:help-agent-collapsed'

/**
 * Floating voice/text help companion (ElevenLabs Conversational AI widget).
 *
 * Collapsible by design: students can hide it so it never covers content
 * (the input bar, buttons, etc.). Collapsed by default on small screens,
 * remembered in localStorage. Uses the widget's NATIVE launcher inside an
 * open panel; the panel mounts ONLY after the <elevenlabs-convai> custom
 * element is actually defined.
 *
 * Scope guard: this is a standalone help buddy for navigation/how-to style
 * questions. It is NOT part of the tutor answer pipeline — /api/tutor answers
 * stay local-Ollama-only and grounded in approved material, per platform rule.
 */
export function HelpAgent() {
  const agentId = process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID
  const hostRef = useRef<HTMLDivElement>(null)
  const mountedRef = useRef(false)
  const [, setTick] = useState(0)
  const [collapsed, setCollapsed] = useState<boolean | null>(null)

  // Start collapsed on phones so the panel never blocks small screens.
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
    if (!agentId || collapsed) return
    let cancelled = false

    const mount = async () => {
      try {
        await customElements.whenDefined('elevenlabs-convai')
      } catch {
        return
      }
      if (cancelled || !hostRef.current || mountedRef.current) return
      const widget = document.createElement('elevenlabs-convai')
      widget.setAttribute('agent-id', agentId)
      hostRef.current.appendChild(widget)
      mountedRef.current = true
      setTick((t) => t + 1)
    }

    const ensureScript = () => {
      const existing = document.getElementById('elevenlabs-convai-script') as HTMLScriptElement | null
      if (existing) return
      const script = document.createElement('script')
      script.id = 'elevenlabs-convai-script'
      script.src = 'https://unpkg.com/@elevenlabs/convai-widget-embed'
      script.async = true
      script.type = 'text/javascript'
      script.onerror = () => console.error('help-agent: ElevenLabs widget script failed to load')
      document.body.appendChild(script)
    }

    ensureScript()
    void mount()

    // One retry in case the custom element was still being defined.
    const retry = setTimeout(() => void mount(), 3000)
    return () => {
      cancelled = true
      clearTimeout(retry)
    }
  }, [agentId, collapsed])

  if (!agentId) return null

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

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label="Open the help companion"
        aria-expanded={false}
        className="fixed bottom-4 right-4 z-40 flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2.5 text-xs font-bold text-rose-600 shadow-card ring-1 ring-rose-200 transition-shadow hover:shadow-pop print:hidden"
      >
        <CircleHelp className="h-4 w-4" />
        Help
      </button>
    )
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 max-w-[calc(100vw-2rem)] print:hidden" data-help-agent-open="true">
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={toggle}
          aria-label="Hide the help companion"
          aria-expanded={true}
          className="mb-1 flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-stone-500 shadow-card ring-1 ring-stone-200 transition-colors hover:text-stone-700"
        >
          <X className="h-3 w-3" />
          Hide help
        </button>
      </div>
      <div ref={hostRef} />
      <p className="sr-only">
        Voice help companion — separate from the syllabus tutor; grounded answers
        come from the Tutor with approved material.
      </p>
    </div>
  )
}
