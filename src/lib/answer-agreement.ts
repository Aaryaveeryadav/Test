/**
 * Approach-answer agreement (pure) — app-side twin of the eval scorer's rule.
 *
 * The four-approach contract demands every approach end with the SAME RESULT,
 * not byte-identical wording. Two final answers agree when they are:
 *   - containment ("2 A" inside "I = 2 A"),
 *   - >=80% stemmed word overlap, or
 *   - numerically equal final values with compatible units ("3/4" ≡ "0.75";
 *     "2 A" vs "2 V" is a contradiction; "a"/"amp"/"ampere" are prefixes).
 *
 * Used by the tutor to DETECT model self-contradiction (it cannot regenerate)
 * and add an honest warning instead of presenting conflicting answers as fact.
 * No imports — must stay runnable under node --experimental-strip-types.
 */

export function stemW(w: string): string {
  if (w.length <= 4) return w
  if (w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.endsWith('ied')) return w.slice(0, -3) + 'y'
  if (/(?:s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2)
  let r = w
  for (const suf of ['ing', 'ed', 'es', 's']) {
    if (r.endsWith(suf) && r.length - suf.length >= 3) {
      r = r.slice(0, -suf.length)
      if (/(.)\1$/.test(r) && !/[aeiou]$/.test(r)) r = r.slice(0, -1)
      break
    }
  }
  return r
}

function norm(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[\u200b-\u200d\uFEFF]/g, '')
    .replace(/[^ \p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function contentWords(s: string): string[] {
  const STOP = new Set(['the', 'a', 'an', 'of', 'in', 'to', 'and', 'is', 'are', 'that', 'this', 'it', 'on', 'for', 'with', 'as', 'at', 'by', 'be', 'or', 'from', 'when', 'which'])
  return norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w))
}

/** FINAL numeric value of an answer (fractions/decimals kept intact) + unit token. */
export function numericProfile(s: string): { value: number; unit: string | null } | null {
  const t = String(s ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}./ ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const ms = [...t.matchAll(/(\d+\/\d+|\d+(?:\.\d+)?)/g)]
  if (ms.length === 0) return null
  const last = ms[ms.length - 1]
  const tok = last[1]
  const value = tok.includes('/') ? Number(tok.split('/')[0]) / Number(tok.split('/')[1]) : Number(tok)
  const after = t.slice(last.index + tok.length, last.index + tok.length + 6)
  const u = /^ ([a-z]{1,4})(?: |$)/.exec(after)
  return { value, unit: u ? u[1] : null }
}

/** "a" ≡ "amp" ≡ "ampere" (prefix); "a" vs "v" is a contradiction. */
function unitsCompatible(x: string | null, y: string | null): boolean {
  if (!x || !y) return true
  return x.startsWith(y) || y.startsWith(x)
}

export function answersAgree(a: string, b: string): boolean {
  const x = norm(a)
  const y = norm(b)
  if (!x || !y) return false
  if (x === y || x.includes(y) || y.includes(x)) return true
  const wx = contentWords(a).map(stemW)
  const wy = new Set(contentWords(b).map(stemW))
  if (wx.length > 0 && wx.filter((w) => wy.has(w)).length / wx.length >= 0.8) return true
  const px = numericProfile(a)
  const py = numericProfile(b)
  if (px && py && Math.abs(px.value - py.value) <= 1e-9 && unitsCompatible(px.unit, py.unit)) return true
  return false
}

/**
 * True when every approach's final answer agrees with the first one. Single-
 * approach or empty lists are trivially consistent.
 */
export function approachesConsistent(answers: string[]): boolean {
  const list = answers.map((a) => String(a ?? '').trim()).filter(Boolean)
  return list.length < 2 || list.slice(1).every((x) => answersAgree(list[0], x))
}
