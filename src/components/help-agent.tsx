'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Floating voice/text help companion (ElevenLabs Conversational AI widget).
 *
 * Scope guard: this is a standalone help buddy for navigation/how-to style
 * questions. It is NOT part of the tutor answer pipeline — /api/tutor answers
 * stay local-Ollama-only and grounded in approved material, per platform rule.
 *
 * Renders nothing until NEXT_PUBLIC_ELEVENLABS_AGENT_ID is configured, so
 * unconfigured environments stay clean. The widget script is loaded once and
 * the custom element is created imperatively (no JSX typing friction with the
 * <elevenlabs-convai> web component).
 */
export function HelpAgent() {
  const agentId = process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID
  const [open, setOpen] = useState(false)
  const hostRef = useRef<HTMLDivElement>(null)
  const insertedRef = useRef(false)

  useEffect(() => {
    if (!open || !agentId || insertedRef.current || !hostRef.current) return
    if (!document.getElementById('elevenlabs-convai-script')) {
      const script = document.createElement('script')
      script.id = 'elevenlabs-convai-script'
      script.src = 'https://unpkg.com/@elevenlabs/convai-widget-embed'
      script.async = true
      script.type = 'text/javascript'
      document.body.appendChild(script)
    }
    const widget = document.createElement('elevenlabs-convai')
    widget.setAttribute('agent-id', agentId)
    hostRef.current.appendChild(widget)
    insertedRef.current = true
  }, [open, agentId])

  if (!agentId) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 print:hidden">
      {open ? (
        <div className="mb-2 w-[min(92vw,380px)] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-bold text-stone-800">
              Sahayak Help <span className="font-normal text-slate-500">· voice &amp; chat</span>
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-slate-500 hover:text-stone-800"
            >
              Hide
            </button>
          </div>
          <div ref={hostRef} />
          <p className="mt-2 text-[11px] leading-snug text-slate-400">
            This voice helper is separate from your syllabus tutor — grounded,
            cited answers always come from the Tutor with your school&apos;s
            approved material.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-12 items-center gap-2 rounded-full bg-rose-600 px-4 text-sm font-bold text-white shadow-lg transition hover:bg-rose-700"
          aria-label="Open Sahayak help agent"
        >
          <span aria-hidden>💬</span> Need help?
        </button>
      )}
    </div>
  )
}
