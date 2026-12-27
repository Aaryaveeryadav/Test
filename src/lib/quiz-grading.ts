/**
 * Quiz answer grading — deterministic, no model calls.
 *
 * `gradeShortAnswer` keeps the original keyword-overlap behaviour for
 * non-numerical answers and ADDS a numeric path: when both the model answer
 * and the student answer contain numbers, compare them numerically —
 *   - exact value match with sign (−2 ≠ 2),
 *   - equivalent fractions and decimals (1/2 == 0.50 == 2/4),
 *   - units checked when the expected answer carries one (2 A ≠ 2 V ≠ bare 2),
 *   - tolerance for rounded decimals (±0.5 % relative or ±1e-9 absolute).
 * A student answer that parses numerically but is wrong is WRONG — it never
 * falls back to keyword overlap.
 *
 * Pure module so tests run directly with `node --experimental-strip-types`.
 */

export interface ParsedNumeric {
  value: number
  unit: string | null
  raw: string
}

const UNIT_ALIASES: Record<string, string> = {
  ohm: 'Ω', ohms: 'Ω', ω: 'Ω',
  amp: 'a', amps: 'a', ampere: 'a', amperes: 'a',
  volt: 'v', volts: 'v',
  watt: 'w', watts: 'w',
  metre: 'm', meter: 'm', metres: 'm', meters: 'm', cm: 'cm', centimetre: 'cm', millimetre: 'mm',
  joule: 'j', joules: 'j',
  second: 's', seconds: 's', sec: 's',
  hour: 'h', hours: 'h', minute: 'min', minutes: 'min',
  newton: 'n', newtons: 'n',
  dioptre: 'd', diopter: 'd',
  kelvin: 'k',
  degree: '°', degrees: '°',
  km: 'km', kilometre: 'km',
  percent: '%'
}

function normalizeUnit(u: string): string {
  const t = u.toLowerCase().replace(/\./g, '')
  return UNIT_ALIASES[t] ?? t
}

/** Pull the FIRST meaningful number (int, decimal, or fraction a/b) plus its unit. */
export function parseNumericAnswer(s: string): ParsedNumeric | null {
  const tokens = parseNumericTokens(s)
  return tokens[0] ?? null
}

/** Every number token (fractions/decimals/ints) with the unit letter(s) that follow it. */
export function parseNumericTokens(s: string): ParsedNumeric[] {
  if (!s) return []
  const text = s
    .replace(/[−–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/≈|=/g, ' ')
    .replace(/,(\d{3})/g, '$1')

  const out: ParsedNumeric[] = []
  const re = /(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)(\s*(?:°|[\p{L}]+))?|(-?\d+(?:\.\d+)?)(\s*(?:°|[\p{L}]+))?/gu
  for (const m of text.matchAll(re)) {
    if (m[1] !== undefined) {
      const den = Number(m[2])
      if (den === 0) continue
      out.push({
        value: Number(m[1]) / den,
        unit: m[3] ? normalizeUnit(m[3].trim()) : null,
        raw: m[0].trim()
      })
    } else {
      out.push({
        value: Number(m[4]),
        unit: m[5] ? normalizeUnit(m[5].trim()) : null,
        raw: m[0].trim()
      })
    }
  }
  return out
}

const EPS = 1e-9

function valueOk(expected: number, given: number): boolean {
  return Math.abs(expected - given) <= Math.max(EPS, Math.abs(expected) * 0.005) || Object.is(expected, given)
}

/**
 * Numeric comparison against the model answer. The model answer often holds
 * FULL WORKING ("I = V/R = 12 V ÷ 6 Ω = 2 A"), so the student's final value
 * is matched against ANY number+unit token of the expected text; a student
 * answer WITH a unit must match both value and unit, and a bare student
 * number only matches a bare number in the expected text (so a missing unit
 * is marked wrong when the expected answer carries one). Returns null when
 * either side has no parseable number — caller falls back to keyword grading.
 */
export function compareNumeric(expected: string, given: string): boolean | null {
  const candidates = parseNumericTokens(expected ?? '')
  const g = parseNumericAnswer(given ?? '')
  if (!g || candidates.length === 0) return null
  for (const t of candidates) {
    if (!valueOk(t.value, g.value)) continue
    if (g.unit === null) {
      if (t.unit === null) return true // bare number matches bare number
      continue
    }
    if (t.unit !== null && t.unit === g.unit) return true
  }
  return false
}

/** Keyword-overlap short-answer grading (the original behaviour, preserved). */
function gradeKeywords(modelAnswer: string, studentAnswer: string): boolean {
  const normalize = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  const modelWords = new Set(normalize(modelAnswer))
  if (modelWords.size === 0) return studentAnswer.trim().length > 0
  const studentWords = normalize(studentAnswer)
  if (studentWords.length === 0) return false
  const hits = studentWords.filter((w) => modelWords.has(w)).length
  return hits / modelWords.size >= 0.5 || hits >= Math.min(3, modelWords.size)
}

/**
 * Grade a short answer against the model answer.
 * Numeric first (values, signs, fractions/decimals, units); keyword overlap
 * only when either side carries no number.
 */
export function gradeShortAnswer(modelAnswer: string, studentAnswer: string): boolean {
  if (!studentAnswer?.trim()) return false
  const numeric = compareNumeric(modelAnswer ?? '', studentAnswer)
  if (numeric !== null) return numeric
  return gradeKeywords(modelAnswer ?? '', studentAnswer)
}
