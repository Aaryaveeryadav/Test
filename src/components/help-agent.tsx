'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Floating voice/text help companion (ElevenLabs Conversational AI widget).
 *
 * Uses the widget's NATIVE launcher: its own bubble opens the agent in one
 * click and its own close button dismisses it — no wrapper panel that can
 * open to blank content. Renders nothing until NEXT_PUBLIC_ELEVENLABS_AGENT_ID
 * is configured.
 *
 * Scope guard: this is a standalone help buddy for navigation/how-to style
 * questions. It is NOT part of the tutor answer pipeline — /api/tutor answers
 * stay local-Ollama-only and grounded in approved material, per platform rule.
 */
export function HelpAgent() {
  const agentId = process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID
  const [scriptReady, setScriptReady] = useState(false)
  const hostRef = useRef<HTMLDivElement>(null)
  const insertedRef = useRef(false)

  // Load the widget script once per page; flip scriptReady when defined.
  useEffect(() => {
    if (!agentId) return
    const existing = document.getElementById('elevenlabs-convai-script') as HTMLScriptElement | null
    if (existing) {
      if (existing.dataset.loaded === '1') setScriptReady(true)
      else existing.addEventListener('load', () => setScriptReady(true), { once: true })
      return
    }
    const script = document.createElement('script')
    script.id = 'elevenlabs-convai-script'
    script.src = 'https://unpkg.com/@elevenlabs/convai-widget-embed'
    script.async = true
    script.type = 'text/javascript'
    script.onload = () => {
      script.dataset.loaded = '1'
      setScriptReady(true)
    }
    script.onerror = () => console.error('help-agent: ElevenLabs widget script failed to load')
    document.body.appendChild(script)
  }, [agentId])

  // Mount the widget only after the custom element is defined, so the agent
  // bubble actually appears instead of an empty slot.
  useEffect(() => {
    if (!scriptReady || insertedRef.current || !hostRef.current || !agentId) return
    const widget = document.createElement('elevenlabs-convai')
    widget.setAttribute('agent-id', agentId)
    hostRef.current.appendChild(widget)
    insertedRef.current = true
  }, [scriptReady, agentId])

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
