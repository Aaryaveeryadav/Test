'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { LogOut, Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { NAV_GROUPS, ROLE_ROOT } from '@/lib/nav-config'
import { BrandLockup } from '@/components/brand'
import { LangToggle } from '@/components/lang-toggle'
import { A11yToggle } from '@/components/a11y-toggle'
import { navLabel, t, type DictKey, type Lang } from '@/lib/i18n'
import type { Role } from '@/lib/types'

const GROUP_KEY: Record<string, DictKey> = {
  Learn: 'group_learn',
  Library: 'group_library',
  Teach: 'group_teach',
  Manage: 'group_manage',
  Platform: 'group_platform'
}

export function AppNav({
  role,
  fullName,
  roleLabel,
  schoolName,
  isDemoSchool = false,
  signOut,
  subjectCount,
  lang = 'en',
  largeText = false,
  dyslexia = false
}: {
  role: Role
  fullName: string
  roleLabel: string
  schoolName: string | null
  isDemoSchool?: boolean
  signOut: () => Promise<void>
  subjectCount?: number | null
  lang?: Lang
  largeText?: boolean
  dyslexia?: boolean
}) {
  const pathname = usePathname()
  const groups = NAV_GROUPS[role] ?? []
  const [menuOpen, setMenuOpen] = useState(false)
  const root = ROLE_ROOT[role]

  // Close the drawer whenever the route changes.
  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  // While the drawer is open: trap Escape, lock page scroll.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [menuOpen])

  const isActive = (href: string, match?: string) =>
    match
      ? pathname === match || pathname.startsWith(match + '/')
      : pathname === href || (href !== `/${root}` && pathname.startsWith(href + '/'))

  const linkCls = (href: string, match?: string) =>
    cn('sidebar-link', isActive(href, match) ? 'sidebar-link-active' : 'sidebar-link-idle')

  const mobileLinkCls = (href: string, match?: string) =>
    cn(
      'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium',
      isActive(href, match) ? 'bg-white text-stone-900 shadow-card ring-1 ring-rose-300' : 'text-stone-600 hover:bg-white/70'
    )

  const navGroupsJsx = (linkClass: (href: string, match?: string) => string, onNavigate?: () => void) =>
    groups.map((group) => (
      <div key={group.label}>
        <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-stone-400">
          {t(lang, GROUP_KEY[group.label] ?? 'group_learn')}
        </p>
        <div className="space-y-1">
          {group.items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={linkClass(item.href, item.match)}
              title={navLabel(lang, item.href, item.label)}
              onClick={onNavigate}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1">{navLabel(lang, item.href, item.label)}</span>
              {item.badge === 'subjects' && subjectCount ? (
                <span className="rounded-full bg-blush-100 px-2 py-0.5 text-xs font-bold text-rose-700">{subjectCount}</span>
              ) : null}
            </Link>
          ))}
        </div>
      </div>
    ))

  const footerJsx = (onNavigate?: () => void) => (
    <>
      {schoolName ? (
        <p className="truncate text-xs font-semibold text-stone-700" title={schoolName}>
          {schoolName}
        </p>
      ) : (
        <p className="text-xs font-semibold text-stone-700">Platform administration</p>
      )}
      {isDemoSchool ? (
        <span
          className="mt-1.5 inline-flex w-fit items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800"
          title="This school is set up with sample demo data — the interface is identical to a live school."
        >
          Demo data
        </span>
      ) : null}
      <p className="mt-1 truncate text-xs text-stone-500">{fullName}</p>
      <p className="text-xs text-stone-400">{roleLabel}</p>
      <LangToggle lang={lang} className="mt-2" />
      <div className="mt-2">
        <A11yToggle largeText={Boolean(largeText)} dyslexia={Boolean(dyslexia)} />
      </div>
      <form action={signOut}>
        <button
          type="submit"
          className={cn(
            'mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-rose-600 transition-colors hover:bg-blush-50',
            onNavigate ? 'justify-start' : 'justify-start'
          )}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {t(lang, 'sign_out')}
        </button>
      </form>
    </>
  )

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-stone-200/70 lg:bg-blush-50">
        <div className="px-4 pb-3 pt-5">
          <BrandLockup />
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-2" aria-label="Main">
          {navGroupsJsx(linkCls)}
        </nav>
        <div className="border-t border-stone-200/70 p-3">{footerJsx()}</div>
      </aside>

      {/* Mobile top bar + hamburger */}
      <div className="sticky top-0 z-30 border-b border-stone-200/70 bg-blush-50 lg:hidden">
        <div className="flex h-14 items-center gap-2 px-3 sm:px-4">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label="Open navigation menu"
            className="-ml-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl text-stone-600 hover:bg-white hover:text-stone-900"
          >
            <Menu className="h-5 w-5" />
          </button>
          <BrandLockup compact />
          <span className="ml-auto" />
          <LangToggle lang={lang} />
          <A11yToggle largeText={Boolean(largeText)} dyslexia={Boolean(dyslexia)} />
        </div>
      </div>

      {/* Mobile navigation drawer (full labels — nothing clipped) */}
      {menuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-stone-900/40"
          />
          <div id="mobile-nav-drawer" className="absolute inset-y-0 left-0 flex w-72 max-w-[86vw] flex-col overflow-y-auto bg-blush-50 shadow-pop">
            <div className="flex items-center justify-between px-4 pb-2 pt-4">
              <BrandLockup />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close navigation menu"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-stone-500 hover:bg-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-4 px-3 py-2" aria-label="Main">
              {navGroupsJsx(mobileLinkCls, () => setMenuOpen(false))}
            </nav>
            <div className="border-t border-stone-200/70 p-3">{footerJsx(() => setMenuOpen(false))}</div>
          </div>
        </div>
      ) : null}
    </>
  )
}
