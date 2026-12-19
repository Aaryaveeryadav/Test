'use client'

import { useRef, useState } from 'react'
import { beginChapterPdfUpload, completeChapterPdfUpload } from '@/actions/master-actions'

/**
 * Chapter-PDF upload card: uploads the file DIRECTLY from the browser to
 * Supabase Storage (one-time signed URL), then asks the server to parse it.
 * This bypasses the ~4.5 MB serverless request-body cap on Vercel — the
 * advertised 25 MB really works. All failures are shown inline; nothing here
 * can throw into the route error boundary.
 */
export function ChapterPdfUploader({
  subjects,
  chapters,
  defaultSubjectId,
  maxMb
}: {
  subjects: { value: string; label: string }[]
  chapters: { value: string; label: string }[]
  defaultSubjectId: string
  maxMb: number
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [subjectId, setSubjectId] = useState(defaultSubjectId)
  const [chapterChoice, setChapterChoice] = useState('new')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState<'' | 'uploading' | 'parsing'>('')
  const [pct, setPct] = useState(0)
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  function pickFile(f: File | null) {
    setFile(f)
    setMsg(null)
    if (f && f.size > maxMb * 1024 * 1024) {
      setMsg({
        kind: 'error',
        text: `That file is ${(f.size / 1024 / 1024).toFixed(1)} MB — the limit is ${maxMb} MB. Split it or compress it first.`
      })
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (!subjectId) {
      setMsg({ kind: 'error', text: 'Please choose the subject first.' })
      return
    }
    if (!file || file.size === 0) {
      setMsg({ kind: 'error', text: 'Please choose a PDF file.' })
      return
    }
    if (file.size > maxMb * 1024 * 1024) {
      setMsg({ kind: 'error', text: `That file is too large — the limit is ${maxMb} MB.` })
      return
    }

    setBusy('uploading')
    setPct(0)
    try {
      // Step 1: server issues a one-time signed upload URL.
      const fd = new FormData()
      fd.set('subject_id', subjectId)
      fd.set('chapter_id', chapterChoice)
      const begin = await beginChapterPdfUpload(fd)
      if (!begin.ok) {
        setMsg({ kind: 'error', text: begin.error })
        return
      }

      // Step 2: browser → storage, with upload progress. The signed URL from
      // step 1 is absolute and carries bucket, path and one-time token — used
      // verbatim (rebuilding it from the token drops the bucket → 400).
      const up = new FormData()
      up.set('file', file)
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('POST', begin.signedUrl)
        xhr.setRequestHeader('x-upsert', 'false')
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) setPct(Math.round((ev.loaded / ev.total) * 100))
        }
        xhr.onload = () =>
          xhr.status >= 200 && xhr.status < 300
            ? resolve()
            : reject(
                new Error(
                  xhr.status === 400
                    ? 'Storage rejected the file (400) — the upload link expired or was already used. Please try again.'
                    : `Storage rejected the file (status ${xhr.status}).`
                )
              )
        xhr.onerror = () => reject(new Error('Network error while uploading to storage.'))
        xhr.send(up)
      })

      // Step 3: server downloads from storage, parses, creates chapter/topics.
      setBusy('parsing')
      const done = await completeChapterPdfUpload({
        path: begin.path,
        filename: file.name,
        subjectId,
        chapterChoice
      })
      if (done.success) {
        setMsg({ kind: 'success', text: done.success })
        setFile(null)
        if (fileRef.current) fileRef.current.value = ''
      } else {
        setMsg({ kind: 'error', text: done.error ?? 'The upload could not be processed.' })
      }
    } catch (err) {
      setMsg({ kind: 'error', text: `Upload failed: ${(err as Error).message}` })
    } finally {
      setBusy('')
      setPct(0)
    }
  }

  const working = busy !== ''
  return (
    <form onSubmit={onSubmit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="up_subject_id">
            Subject <span className="text-rose-600">*</span>
          </label>
          <select
            id="up_subject_id"
            className="input"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            disabled={working}
            required
          >
            <option value="">— choose a subject —</option>
            {subjects.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="up_chapter_id">Chapter</label>
          <select
            id="up_chapter_id"
            className="input"
            value={chapterChoice}
            onChange={(e) => setChapterChoice(e.target.value)}
            disabled={working}
          >
            <option value="new">➕ Auto-create from this PDF (recommended)</option>
            {chapters.length > 0 ? (
              <optgroup label="Existing chapters">
                {chapters.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
          <p className="mt-1 text-[11px] text-slate-500">
            Auto-create reads the chapter number &amp; title from the PDF (or its filename) and attaches to the
            existing chapter when one with the same number is already there.
          </p>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="up_pdf_file">
            PDF file <span className="text-rose-600">*</span>
          </label>
          <input
            ref={fileRef}
            id="up_pdf_file"
            type="file"
            accept="application/pdf"
            className="input pt-1.5"
            disabled={working}
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Uploads go straight to secure storage (up to {maxMb} MB). Parsing can take a few seconds; scanned
            (image-only) PDFs store fine but can&apos;t auto-fill topics.
          </p>
        </div>
      </div>

      {busy === 'uploading' ? (
        <div className="mt-3" role="status" aria-live="polite">
          <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200">
            <div className="h-full rounded-full bg-rose-600 transition-all" style={{ width: `${Math.max(pct, 4)}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-500">Uploading… {pct}%</p>
        </div>
      ) : null}
      {busy === 'parsing' ? (
        <p className="mt-3 text-xs text-slate-500" role="status" aria-live="polite">
          Reading the PDF, creating the chapter and drafting topics… this can take a few seconds.
        </p>
      ) : null}

      {msg ? (
        <div
          className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
            msg.kind === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
          role={msg.kind === 'success' ? 'status' : 'alert'}
          aria-live="polite"
        >
          {msg.text}
        </div>
      ) : null}

      <div className="mt-3">
        <button type="submit" className="btn-primary" disabled={working}>
          {working ? 'Working…' : 'Upload PDF & extract topics'}
        </button>
      </div>
    </form>
  )
}
