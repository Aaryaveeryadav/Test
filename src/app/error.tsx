'use client'

import { useEffect } from 'react'

/**
 * Route-level error boundary. Two jobs:
 *  1. Self-heal the "stale tab after a deploy" crash: when the browser holds
 *     the previous build's chunk map, client-side navigation 404s on missing
 *     JS chunks (ChunkLoadError). A single automatic reload pulls the new
 *     build; the sessionStorage guard prevents reload loops.
 *  2. Give every other error a visible recovery path instead of the blank
 *     "Application error" white screen.
 */
export default function Error({
  error,
  reset
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    const msg = `${error?.name ?? ''} ${error?.message ?? ''}`
    const isChunkError =
      /ChunkLoadError|Loading chunk|dynamically imported module|Failed to fetch dynamically|missing required fallback/i.test(msg)
    if (isChunkError) {
      const key = 'sahayak-chunk-reload-at'
      const last = Number(window.sessionStorage.getItem(key) ?? 0)
      if (Date.now() - last > 15_000) {
        window.sessionStorage.setItem(key, String(Date.now()))
        window.location.reload()
        return
      }
    }
    console.error('[sahayak] route error:', error)
  }, [error])

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h2 className="text-xl font-bold text-stone-800">Something went wrong</h2>
      <p className="max-w-md text-sm text-slate-600">
        This can happen right after an update is deployed while a page was already open. Reloading picks up the
        newest version of the app.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" className="btn-primary px-4 py-2" onClick={() => window.location.reload()}>
          Reload the app
        </button>
        <button type="button" className="btn-secondary px-4 py-2" onClick={() => reset()}>
          Try again without reloading
        </button>
      </div>
      {error?.digest ? <p className="text-xs text-slate-400">Error reference: {error.digest}</p> : null}
    </div>
  )
}
