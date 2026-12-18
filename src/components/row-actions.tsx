'use client'

import { useActionState, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { SubmitButton } from '@/components/action-form'
import { archiveCurriculumEntity } from '@/actions/master-actions'

/**
 * Per-row actions for the master curriculum table.
 * - Edit navigates programmatically (and jumps to the edit form anchor) so it
 *   always reacts, even before hydration the plain Link fallback still works.
 * - Archive/Restore submits the server action directly and refreshes the
 *   server-rendered table on success, with inline error/success feedback.
 */
export function RowActions({
  entity,
  rowId,
  status,
  childHref,
  childLabel
}: {
  entity: string
  rowId: string
  status: string
  childHref: string | null
  childLabel: string | null
}) {
  const router = useRouter()
  const archived = status === 'archived'
  const [state, formAction] = useActionState(archiveCurriculumEntity, {})
  const [visible, setVisible] = useState(true)

  // The action revalidates its own path; refresh as well so the row state and
  // the banner always reflect the database immediately.
  useEffect(() => {
    if (state.success) router.refresh()
  }, [state.success, router])

  // Auto-dismiss feedback (success 5 s, error 8 s) so toggling Archive/Restore
  // repeatedly can never stack old messages under the row.
  useEffect(() => {
    if (!state.error && !state.success) return
    setVisible(true)
    const timer = setTimeout(() => setVisible(false), state.error ? 8000 : 5000)
    return () => clearTimeout(timer)
  }, [state.error, state.success])

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {childHref && childLabel ? (
        <Link href={childHref} className="text-xs font-semibold text-stone-500 hover:text-rose-600 hover:underline">
          {childLabel} →
        </Link>
      ) : null}
      <Link
        href={`/master/curriculum/${entity}?edit=${rowId}#edit-form`}
        className="text-xs font-semibold text-rose-600 hover:underline"
      >
        Edit
      </Link>
      <form action={formAction} className="inline">
        <input type="hidden" name="entity" value={entity} />
        <input type="hidden" name="id" value={rowId} />
        <input type="hidden" name="archived" value={archived ? '0' : '1'} />
        <SubmitButton variant="secondary" className="px-2 py-1 text-xs">
          {archived ? 'Restore' : 'Archive'}
        </SubmitButton>
      </form>
      {state.error && visible ? <span className="w-full text-xs font-medium text-rose-600">{state.error}</span> : null}
      {state.success && visible ? <span className="w-full text-xs font-medium text-emerald-700">{state.success}</span> : null}
    </div>
  )
}
