'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { cn } from '@/lib/utils'

/**
 * Reading-support toggles — cookie-backed so the server renders the right
 * <html> classes (no layout redesign, works with both languages and mobile).
 * They change text size / spacing only; they never change content or scope.
 */
export function A11yToggle({
  largeText,
  dyslexia
}: {
  largeText: boolean
  dyslexia: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  const set = (key: string, on: boolean) => {
    document.cookie = `${key}=${on ? '1' : ''};path=/;max-age=31536000;samesite=lax`
    startTransition(() => router.refresh())
  }

  return (
    <span
      className={cn('inline-flex overflow-hidden rounded-full border border-stone-200 bg-white text-xs font-bold shadow-card', pending && 'opacity-60')}
      role="group"
      aria-label="Reading support"
    >
      <button
        type="button"
        onClick={() => set('sahayak-a11y-large', !largeText)}
        aria-pressed={largeText}
        title="Large text"
        className={cn('px-2.5 py-1', largeText ? 'bg-rose-600 text-white' : 'text-stone-500 hover:text-stone-800')}
      >
        A+
      </button>
      <button
        type="button"
        onClick={() => set('sahayak-a11y-dyslexia', !dyslexia)}
        aria-pressed={dyslexia}
        title="Dyslexia-friendly reading (wider spacing, clearer letterforms)"
        className={cn('px-2.5 py-1', dyslexia ? 'bg-rose-600 text-white' : 'text-stone-500 hover:text-stone-800')}
      >
        <span aria-hidden="true">Fx</span>
        <span className="sr-only">Dyslexia-friendly reading</span>
      </button>
    </span>
  )
}
