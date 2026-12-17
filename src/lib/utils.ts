export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}

export function formatDate(d: string | Date | null | undefined): string {
  if (!d) return '—'
  const date = typeof d === 'string' ? new Date(d) : d
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatDateTime(d: string | Date | null | undefined): string {
  if (!d) return '—'
  const date = typeof d === 'string' ? new Date(d) : d
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'
  })
}

export function truncate(s: string, n: number): string {
  if (s.length <= n) return s
  return s.slice(0, n - 1) + '…'
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}

/**
 * Indian academic-year window (1 April → 31 March): a date in Nov 2026
 * belongs to AY "2026-2027"; Jan 2026 to "2025-2026". Single shared helper so
 * admin, teacher and student screens all show the SAME format.
 */
export function academicYearOf(d: string | Date | null | undefined): string | null {
  if (!d) return null
  const date = typeof d === 'string' ? new Date(d) : d
  if (Number.isNaN(date.getTime())) return null
  const y = date.getFullYear()
  return date.getMonth() >= 3 ? `${y}-${y + 1}` : `${y - 1}-${y}`
}

/** Current academic-year string, e.g. "2026-2027". */
export function currentAcademicYear(): string {
  return academicYearOf(new Date()) ?? String(new Date().getFullYear())
}

/**
 * Display-normalize any stored academic_year value: bare "2026" renders as
 * "2026-2027"; "2026-2027" passes through untouched.
 */
export function displayAcademicYear(ay: string | null | undefined): string {
  if (!ay) return '—'
  if (/^\d{4}$/.test(ay.trim())) {
    const y = Number(ay.trim())
    return `${ay}-${y + 1}`
  }
  return ay
}

export function masteryLabel(pct: number | null): string {
  if (pct === null) return 'Not started'
  if (pct >= 80) return 'Strong'
  if (pct >= 50) return 'Getting there'
  if (pct >= 25) return 'Needs practice'
  return 'Needs attention'
}

/**
 * Demo seed rows carry a trailing " [DEMO]" marker. The database is cleaned by
 * migration 20251126000010, but older cached/derived text can still contain
 * the marker — strip it at render time so it never reaches students.
 */
export function stripDemoSuffix(text: string | null | undefined): string {
  return (text ?? '').replace(/\s*\[DEMO\]\s*$/i, '').trimEnd()
}
