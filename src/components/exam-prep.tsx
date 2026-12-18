'use client'

import { useEffect, useRef } from 'react'

/**
 * Fires the idempotent rollover once per page mount: past planned days are
 * marked missed and the remaining schedule regenerates with the latest
 * evidence. Server components cannot write, so the page pings this tiny
 * endpoint; the response is ignored unless debugging.
 */
export function RolloverPing({ subjectId }: { subjectId: string }) {
  const fired = useRef(false)
  useEffect(() => {
    if (fired.current) return
    fired.current = true
    fetch('/api/exam-prep/rollover', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subjectId })
    }).catch(() => {
      /* rollover is best-effort; the plan still renders */
    })
  }, [subjectId])
  return null
}
