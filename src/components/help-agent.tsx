'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Floating voice/text help companion (ElevenLabs Conversational AI widget).
 *
 * Uses the widget's NATIVE launcher: its own bubble opens the agent in one
 * click and its own close button dismisses it. Mounts ONLY after the script
 * has actually defined the <elevenlabs-convai> custom element (a plain
 * onload race otherwise leaves an invisible element), with one delayed retry
 * in case the definition lands late.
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

  useEffect(() => {
    if (!agentId) return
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
  }, [agentId])

  if (!agentId) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 print:hidden">
      <div ref={hostRef} />
      <p className="sr-only">
        Voice help companion — separate from the syllabus tutor; grounded answers
        come from the Tutor with approved material.
      </p>
    </div>
  )
}
