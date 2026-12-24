'use client'

import { useState } from 'react'
import { Image as ImageIcon } from 'lucide-react'

/**
 * "View page N" toggle that reveals the rendered page image for a citation.
 * Images are served by /api/page-image (authenticated; private bucket), so
 * the original diagrams/figures that text extraction loses stay visible to
 * students. Renders nothing if the image request fails (e.g. page not
 * rendered yet) so old stored messages degrade gracefully.
 */
export function PageImageLink({ documentId, page }: { documentId: string; page: number }) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)

  if (failed) return null
  return (
    <span className="ml-1 inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded px-1 font-semibold text-rose-600 underline decoration-dotted hover:text-rose-700"
      >
        <ImageIcon className="h-3 w-3" aria-hidden />
        {open ? 'hide page' : `view page ${page}`}
      </button>
      {open ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/page-image?doc=${documentId}&page=${page}`}
          alt={`Original page ${page}`}
          loading="lazy"
          className="mt-1 block max-h-[28rem] w-auto max-w-full rounded-md border border-slate-200 bg-white"
          onError={() => setFailed(true)}
        />
      ) : null}
    </span>
  )
}
