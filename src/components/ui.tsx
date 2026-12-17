import Link from 'next/link'
import type { ReactNode } from 'react'
import { cn, masteryLabel } from '@/lib/utils'

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('card', className)}>{children}</div>
}

export function CardTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 className="card-title mb-0">{children}</h2>
      {right}
    </div>
  )
}

const TONES: Record<string, string> = {
  slate: 'bg-slate-100 text-slate-700',
  indigo: 'bg-blush-100 text-rose-700',
  green: 'bg-emerald-100 text-emerald-700',
  amber: 'bg-amber-100 text-amber-800',
  rose: 'bg-rose-100 text-rose-700',
  sky: 'bg-sky-100 text-sky-700'
}

export function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: keyof typeof TONES | string }) {
  return <span className={cn('badge', TONES[tone] ?? TONES.slate)}>{children}</span>
}

/**
 * Single page-heading style: serif title, optional supporting line, optional
 * meta chips (board / class / academic year…) and page-level actions.
 */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="font-serif text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
      {subtitle ? <p className="mt-1.5 max-w-3xl text-sm text-slate-500">{subtitle}</p> : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  )
}

/** Small labelled context chips (board, class, academic year…). */
export function MetaChips({ items, className }: { items: [string, string][]; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-1.5', className)} aria-label="Study scope">
      {items.map(([label, value]) => (
        <li key={label} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-white px-2 py-1 text-xs ring-1 ring-stone-200">
          <span className="shrink-0 text-stone-400">{label}:</span>
          <span className="min-w-0 truncate font-semibold text-stone-700" title={value}>
            {value}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  )
}

/**
 * Friendly empty state: explains what belongs here and (optionally) offers the
 * relevant next step instead of leaving a blank area.
 */
export function EmptyState({
  title,
  hint,
  icon,
  action
}: {
  title: string
  hint?: string
  icon?: ReactNode
  action?: { href: string; label: string }
}) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-6 text-center sm:p-8">
      {icon ? (
        <span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-blush-100 text-rose-500" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <p className="font-semibold text-stone-700">{title}</p>
      {hint ? <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{hint}</p> : null}
      {action ? (
        <Link href={action.href} className="btn-secondary mt-4 inline-flex px-4">
          {action.label}
        </Link>
      ) : null}
    </div>
  )
}

/**
 * Progress bar — calm, single-accent: emerald once near-complete, rose while
 * in progress, amber when just started. The % is always printed beside it so
 * meaning never depends on colour alone.
 */
export function ProgressBar({ pct }: { pct: number | null }) {
  const v = pct ?? 0
  const tone = v >= 80 ? 'bg-emerald-500' : v >= 40 ? 'bg-rose-500' : 'bg-amber-500'
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-full min-w-[60px] overflow-hidden rounded-full bg-stone-200/80">
        <div className={cn('h-full rounded-full transition-all', tone)} style={{ width: `${Math.min(v, 100)}%` }} />
      </div>
      <span className="w-10 shrink-0 text-right text-xs font-semibold text-slate-600">{pct === null ? '—' : `${pct}%`}</span>
    </div>
  )
}

export function MasteryBadge({ pct }: { pct: number | null }) {
  const tone = pct === null ? 'slate' : pct >= 80 ? 'green' : pct >= 50 ? 'indigo' : pct >= 25 ? 'amber' : 'rose'
  return <Badge tone={tone}>{masteryLabel(pct)}</Badge>
}

/** Shows the exact study scope of the current session (school → chapter). */
export function ScopeBar({ items }: { items: [string, string][] }) {
  return (
    <MetaChips
      className="bg-slate-100 px-3 py-2 ring-0"
      items={items}
    />
  )
}

export function DisclaimerNote({ children }: { children?: ReactNode }) {
  return (
    <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
      {children ??
        'AI answers can be wrong or incomplete. Always cross-check important facts with your textbook and teachers — answers are not guaranteed to be correct.'}
    </p>
  )
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-sm font-medium text-rose-600 hover:underline">
      ← {children}
    </Link>
  )
}

export function Th({ children }: { children: ReactNode }) {
  return <th className="th">{children}</th>
}

export function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn('td', className)}>{children}</td>
}
