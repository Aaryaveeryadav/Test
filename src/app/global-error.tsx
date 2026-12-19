'use client'

import { useEffect } from 'react'

/**
 * Root-level error boundary — catches crashes that unmount the root layout
 * itself, where nothing else is left to render, so it must draw its own
 * <html>/<body>. Same chunk-error self-heal as src/app/error.tsx.
 */
export default function GlobalError({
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
    console.error('[sahayak] global error:', error)
  }, [error])

  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', background: '#fdf6f3', margin: 0 }}>
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            padding: 24,
            textAlign: 'center'
          }}
        >
          <h2 style={{ fontSize: 20, color: '#292524', margin: 0 }}>Something went wrong</h2>
          <p style={{ color: '#57534e', fontSize: 14, maxWidth: 420, margin: 0 }}>
            This can happen right after an update is deployed while a page was already open. Reloading picks up the
            newest version of the app.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                background: '#be123c',
                color: 'white',
                border: 'none',
                borderRadius: 8,
                padding: '10px 16px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Reload the app
            </button>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                background: 'transparent',
                color: '#be123c',
                border: '1px solid #be123c',
                borderRadius: 8,
                padding: '10px 16px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Try again without reloading
            </button>
          </div>
          {error?.digest ? <p style={{ color: '#a8a29e', fontSize: 12, margin: 0 }}>Error reference: {error.digest}</p> : null}
        </div>
      </body>
    </html>
  )
}
