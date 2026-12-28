/**
 * Exact mathematical solver — deterministic, offline, no model calls.
 *
 * Scope (Class 10 Mathematics):
 *   - exact arithmetic over rationals (integers, fractions a/b, decimals)
 *   - single-variable linear equations        (2x + 3 = 11)
 *   - pairs of linear equations in two vars   (2x + y = 5, x − y = 1)
 *   - quadratics with EXACT (rational) roots  (x² − 5x + 6 = 0)
 *   - degenerate cases: no solution / infinitely many solutions
 *
 * Everything outside this scope returns { solved: false } and the question
 * flows to the existing tutor model unchanged. The solver NEVER invents
 * values: a question with missing coefficients is unsupported, not guessed.
 *
 * Pure module (no imports, no server-only) so tests can run it directly with
 * `node --experimental-strip-types`.
 */

// --- Exact rationals ---------------------------------------------------------

export interface Frac {
  n: bigint // numerator, sign carried here
  d: bigint // denominator > 0
}

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a
  b = b < 0n ? -b : b
  while (b) {
    const t = a % b
    a = b
    b = t
  }
  return a || 1n
}

export function frac(n: bigint | number, d: bigint | number = 1n): Frac {
  let N = typeof n === 'number' ? BigInt(Math.round(n)) : n
  let D = typeof d === 'number' ? BigInt(Math.round(d)) : d
  if (D === 0n) throw new Error('division by zero')
  if (D < 0n) {
    N = -N
    D = -D
  }
  const g = gcd(N, D)
  return { n: N / g, d: D / g }
}

const F_ZERO = frac(0n)
const F_ONE = frac(1n)

export const fAdd = (a: Frac, b: Frac) => frac(a.n * b.d + b.n * a.d, a.d * b.d)
export const fSub = (a: Frac, b: Frac) => frac(a.n * b.d - b.n * a.d, a.d * b.d)
export const fMul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d)
export const fDiv = (a: Frac, b: Frac) => {
  if (b.n === 0n) throw new Error('division by zero')
  return frac(a.n * b.d, a.d * b.n)
}
export const fEq = (a: Frac, b: Frac) => a.n === b.n && a.d === b.d
export const fIsZero = (a: Frac) => a.n === 0n
export const fIsInt = (a: Frac) => a.d === 1n

/** Decimal string → exact fraction (0.25 → 1/4). */
export function decimalToFrac(s: string): Frac {
  const t = s.trim()
  if (!/^-?\d*\.\d+$/.test(t) && !/^-?\d+$/.test(t)) throw new Error(`not a decimal: ${s}`)
  const neg = t.startsWith('-')
  const body = neg ? t.slice(1) : t
  const [int, dec = ''] = body.split('.')
  const d = 10n ** BigInt(dec.length)
  const n = BigInt(int || '0') * d + BigInt(dec || '0')
  return frac(neg ? -n : n, d)
}

/** Pretty render: integer > fraction > rounded decimal hint. */
export function fStr(a: Frac): string {
  if (fIsInt(a)) return a.n.toString()
  const dec = Number(a.n) / Number(a.d)
  return `${a.n}/${a.d} (= ${Number.isInteger(dec) ? dec : dec.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')})`
}

/** Tokenize an arithmetic expression into an exact value. Supports + − * / × ÷ ( ) ^ with integers, decimals and fractions. */
export function evaluateExpression(input: string): Frac {
  const expr = input
    .replace(/[−–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/\s+/g, '')
  if (!expr || /[a-zA-Z]/.test(expr)) throw new Error('not a pure arithmetic expression')

  let pos = 0
  const peek = () => expr[pos]
  const eat = (c: string) => {
    if (expr[pos] === c) {
      pos++
      return true
    }
    return false
  }

  function parseExpr(): Frac {
    let v = parseTerm()
    for (;;) {
      if (eat('+')) v = fAdd(v, parseTerm())
      else if (eat('-')) v = fSub(v, parseTerm())
      else return v
    }
  }
  function parseTerm(): Frac {
    let v = parsePow()
    for (;;) {
      if (eat('*')) v = fMul(v, parsePow())
      else if (eat('/')) v = fDiv(v, parsePow())
      else return v
    }
  }
  function parsePow(): Frac {
    const base = parseAtom()
    if (eat('^')) {
      const e = parseAtom()
      if (!fIsInt(e) || e.n < 0n || e.d !== 1n) throw new Error('unsupported exponent')
      let acc = F_ONE
      for (let i = 0; i < Number(e.n); i++) acc = fMul(acc, base)
      return acc
    }
    return base
  }
  function parseAtom(): Frac {
    if (eat('-')) {
      const v = parseAtom() // unary minus — evaluate the operand ONCE
      return { n: -v.n, d: v.d }
    }
    if (eat('+')) return parseAtom() // explicit unary plus
    if (eat('(')) {
      const v = parseExpr()
      if (!eat(')')) throw new Error('unbalanced parenthesis')
      return v
    }
    const m = /^\d+(?:\.\d+)?/.exec(expr.slice(pos))
    if (!m) throw new Error(`unexpected token at ${pos}: '${peek() ?? 'end'}'`)
    pos += m[0].length
    // a/b fraction written with explicit slash is handled by '/' in parseTerm
    return decimalToFrac(m[0])
  }

  const value = parseExpr()
  if (pos !== expr.length) throw new Error(`trailing input at ${pos}`)
  return value
}

// --- Canonicalisation --------------------------------------------------------

/** Normalise unicode maths and strip question phrasing; returns null when letters remain that cannot be variables. */
function canonicalize(raw: string): { equations: string[]; arith: string | null } | null {
  const t0 = raw
    .toLowerCase()
    .replace(/[−–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/’|'|\?|!|:/g, '')
    .replace(/\./g, (m, i, s: string) => (/\d$/.test(s.slice(0, i)) && /\d/.test(s.slice(i + 1, i + 2)) ? '.' : ' ')) // keep decimals, drop sentence dots

  // Split multi-equation questions FIRST (",", "and", "&"), then strip the
  // command words per part — stripping before splitting would eat "and".
  const parts = t0
    .split(/\band\b|[,;&]/)
    .map((p) =>
      p
        .replace(
          /\b(please|solve|simplify|evaluate|find|calculate|compute|the|value|values|of|following|equations?|pair|system|check|answer|exact|exactly|nearest|tenth|hundredth|question|given|sum|product|respectively|by|factorisation|factorization|using|formula|method)\b/g,
          ' '
        )
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
  if (parts.length === 0) return null

  // Unknown variables: allow x, y, z only. Any other latin letter (a–w)
  // means there is still prose left → unsupported.
  for (const p of parts) {
    const letters = p.match(/[a-w]/g)
    if (letters) return null
  }
  const all = parts.join(' ')
  if (!/[xyz]/.test(all)) {
    return { equations: [], arith: parts[0] }
  }
  if (parts.some((p) => !p.includes('='))) return null
  return { equations: parts, arith: null }
}

// --- Linear parsing helpers --------------------------------------------------

interface LinearTerm {
  coef: Frac
  varName: string | null
}

/** Parse one side of a linear equation like "2x + 3 - y" into terms (+ constant). */
function parseLinearSide(side: string): { terms: LinearTerm[]; constant: Frac } {
  const s = side.replace(/\s+/g, '')
  if (!s) throw new Error('empty side')
  const tokens: string[] = []
  let buf = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if ((c === '+' || c === '-') && buf && buf !== '+' && buf !== '-') {
      tokens.push(buf)
      buf = c
    } else {
      buf += c
    }
  }
  tokens.push(buf)

  const terms: LinearTerm[] = []
  let constant = F_ZERO
  for (const tok of tokens) {
    const t = tok.replace(/^\+/, '')
    if (!t || t === '+' || t === '-') throw new Error(`bad term '${tok}'`)
    const neg = t.startsWith('-')
    const body = neg ? t.slice(1) : t
    if (!body) throw new Error(`bad term '${tok}'`)
    const mv = /^(\d+(?:\.\d+)?)?\*?([xyz])$/.exec(body)
    if (mv) {
      const coef = mv[1] ? decimalToFrac(mv[1]) : F_ONE
      terms.push({ coef: neg ? { n: -coef.n, d: coef.d } : coef, varName: mv[2] })
    } else if (/^\d+(?:\.\d+)?$/.test(body)) {
      const v = decimalToFrac(body)
      constant = neg ? fSub(constant, v) : fAdd(constant, v)
    } else {
      throw new Error(`unsupported term '${body}'`)
    }
  }
  return { terms, constant }
}

function parseLinearEquation(eq: string): { coef: Map<string, Frac>; constant: Frac } {
  const sides = eq.split('=')
  if (sides.length !== 2) throw new Error(`expected one '=' in '${eq}'`)
  const L = parseLinearSide(sides[0])
  const R = parseLinearSide(sides[1])
  const coef = new Map<string, Frac>()
  for (const t of L.terms) coef.set(t.varName!, fAdd(coef.get(t.varName!) ?? F_ZERO, t.coef))
  for (const t of R.terms) coef.set(t.varName!, fSub(coef.get(t.varName!) ?? F_ZERO, t.coef))
  // Σcoef·v = (right constants) − (left constants)
  return { coef, constant: fSub(R.constant, L.constant) }
}

// --- Solvers -----------------------------------------------------------------

export type Solved =
  | { solved: true; kind: 'arithmetic'; question: string; answer: string; steps: string[]; verification: string }
  | { solved: true; kind: 'linear'; unknown: string; question: string; root: Frac; answer: string; steps: string[]; verification: string }
  | { solved: true; kind: 'system'; unknowns: [string, string]; question: string; values: Frac[]; answer: string; steps: string[]; verification: string }
  | { solved: true; kind: 'quadratic'; unknown: string; question: string; roots: Frac[]; answer: string; steps: string[]; verification: string }
  | { solved: true; kind: 'no_solution' | 'infinite_solutions'; question: string; answer: string; steps: string[]; verification: string }

/** Try every supported solver in order; null = hand off to the tutor model. */
export function trySolveMath(rawQuestion: string): Solved | null {
  const canon = canonicalize(rawQuestion)
  if (!canon) return null

  if (canon.arith !== null) {
    return tryArithmetic(rawQuestion, canon.arith)
  }
  const eqs = canon.equations
  if (eqs.length === 1) {
    return trySingleEquation(rawQuestion, eqs[0])
  }
  if (eqs.length === 2) {
    return trySystem(rawQuestion, eqs[0], eqs[1])
  }
  return null
}

function tryArithmetic(question: string, expr: string): Solved | null {
  try {
    const value = evaluateExpression(expr)
    const steps = [`Given expression: ${expr.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ')}`, 'Apply BODMAS with exact fractions (decimals converted to fractions first).', `Result: ${fStr(value)}`]
    const check = evaluateExpression(expr) // deterministic re-evaluation
    return {
      solved: true,
      kind: 'arithmetic',
      question,
      answer: fStr(value),
      steps,
      verification: fEq(value, check) ? 'Re-evaluated exactly — both passes agree.' : 'mismatch'
    }
  } catch {
    return null
  }
}


/**
 * TRUE substitution verification for a single-variable linear equation:
 * both ORIGINAL sides are evaluated exactly at the root and compared
 * ("2 × 7 − 3 = 11, right side 11 — both sides equal ✓"), not just the
 * collected form (which showed "2 × 7 = 14 ✓" — true but incomplete).
 * Falls back to the collected-form statement if evaluation fails.
 */
function linearVerification(eq: string, name: string, root: Frac, collectedOk: boolean): string {
  const [lhsRaw, rhsRaw] = eq.split('=').map((side) => side.trim())
  if (!lhsRaw || !rhsRaw) return collectedOk ? `Substitution check: ${fStr(root)} satisfies the collected equation ✓` : 'substitution failed'
  const substitute = (side: string): string =>
    side
      .replace(new RegExp(`(?<=\\d)(?=${name})`, 'g'), '*')
      .replace(new RegExp(`\\b${name}\\b`, 'g'), fStr(root))
  try {
    const lv = evaluateExpression(substitute(lhsRaw))
    const rv = evaluateExpression(substitute(rhsRaw))
    if (!lv || !rv) throw new Error('n/a')
    const show = (side: string) =>
      substitute(side)
        .replace(/\*/g, ' × ')
        .replace(/-/g, ' − ')
        .replace(/\s+/g, ' ')
        .trim()
    if (fEq(lv, rv)) {
      // don't print "11 = 11" — show the right side's expression only when it IS one
      const rhsText = show(rhsRaw) === fStr(rv) ? fStr(rv) : `${show(rhsRaw)} = ${fStr(rv)}`
      return `Substitution check: left side ${show(lhsRaw)} = ${fStr(lv)}, right side ${rhsText} — both sides equal ✓`
    }
    return collectedOk
      ? `Substitution check: collected form verified (${fStr(root)} satisfies it), but original sides differ (${fStr(lv)} vs ${fStr(rv)}) — mismatch`
      : 'substitution failed'
  } catch {
    return collectedOk ? `Substitution check: ${fStr(root)} satisfies the collected equation ✓` : 'substitution failed'
  }
}

function trySingleEquation(question: string, eq: string): Solved | null {
  // quadratic?  ax^2 + bx + c = 0
  if (/\^2/.test(eq)) return tryQuadratic(question, eq)
  try {
    const { coef, constant } = parseLinearEquation(eq)
    const vars = [...coef.entries()].filter(([, c]) => !fIsZero(c))
    const zeroVars = [...coef.entries()].filter(([, c]) => fIsZero(c))
    if (vars.length === 1) {
      const [name, c] = vars[0]
      if (fIsZero(c)) return null // unreachable
      const root = fDiv(constant, c)
      const steps = [
        `Given: ${eq.replace(/\*/g, '')}  (unknown: ${name})`,
        `Collect like terms: ${fStr(c)}${name} = ${fStr(constant)}`,
        `Divide both sides by ${fStr(c)}: ${name} = ${fStr(constant)} ÷ (${fStr(c)}) = ${fStr(root)}`
      ]
      const lhs = fAdd(fMul(c, root), zeroVars.reduce((acc, [, z]) => fAdd(acc, z), F_ZERO))
      const ok = fEq(lhs, constant)
      return {
        solved: true,
        kind: 'linear',
        unknown: name,
        question,
        root,
        answer: `${name} = ${fStr(root)}`,
        steps,
        verification: linearVerification(eq, name, root, ok)
      }
    }
    if (vars.length === 0) {
      if (fIsZero(constant)) {
        return {
          solved: true,
          kind: 'infinite_solutions',
          question,
          answer: 'Infinitely many solutions — the equation is an identity (0 = 0).',
          steps: [`Given: ${eq.replace(/\*/g, '')}`, 'Both sides simplify to the same expression, so every value of the variable satisfies it.'],
          verification: 'Simplifies to 0 = 0 for any value of the unknown.'
        }
      }
      return {
        solved: true,
        kind: 'no_solution',
        question,
        answer: 'No solution — the equation simplifies to a contradiction.',
        steps: [`Given: ${eq.replace(/\*/g, '')}`, `Collect like terms: 0 = ${fStr(constant)}, which is impossible.`],
        verification: 'The variable cancels out, leaving a false statement.'
      }
    }
    return null // two unknowns in one equation — underdetermined → model
  } catch {
    return null
  }
}

function polyCoefs(eq: string): { a: Frac; b: Frac; c: Frac; unknown: string } | null {
  // Accept forms like: x^2-5x+6, 2x^2, x^2=9 (→ x^2-9), 3x^2-12=0
  let norm = eq.replace(/\s+/g, '')
  if (!norm.includes('^2')) return null
  if ((norm.match(/\^2/g) ?? []).length > 1) return null
  if (!norm.includes('=')) return null
  // move RHS to LHS when RHS is a pure number or a simple expression
  const sides = norm.split('=')
  if (sides[1] && /^[0-9./+-]*$/.test(sides[1]) && sides[1] !== '') {
    norm = `${sides[0]}-(${sides[1]})`
  } else if (sides[1] === '') {
    return null
  } else {
    return null // x² on both sides — keep for the model
  }
  const unknown = (norm.match(/[xyz]/) ?? [])[0]
  if (!unknown) return null
  // Drop parentheses that wrap a bare number or nothing meaningful; parens
  // containing variables (factored form) stay unsupported → tutor model.
  if (/\([^()]*[xyz][^()]*\)/.test(norm)) return null
  norm = norm.replace(/[()]/g, '')
  // tokenize into signed terms
  const tokens: string[] = []
  let buf = ''
  for (const ch of norm.replace('=', '')) {
    if ((ch === '+' || ch === '-') && buf) {
      tokens.push(buf)
      buf = ch
    } else {
      buf += ch
    }
  }
  tokens.push(buf)
  let a = F_ZERO
  let b = F_ZERO
  let c = F_ZERO
  for (const tokRaw of tokens) {
    const tok = tokRaw.replace(/[()]/g, '').replace(/^\+/, '')
    if (!tok) continue
    const neg = tok.startsWith('-')
    const body = neg ? tok.slice(1) : tok
    if (!body) continue
    const sign = (f: Frac) => (neg ? { n: -f.n, d: f.d } : f)
    if (new RegExp(`^\\d*(?:\\.\\d+)?\\*?${unknown}\\^2$`).test(body)) {
      const k = body.replace(new RegExp(`\\*?${unknown}\\^2$`), '')
      a = fAdd(a, sign(k ? decimalToFrac(k) : F_ONE))
    } else if (new RegExp(`^\\d*(?:\\.\\d+)?\\*?${unknown}$`).test(body)) {
      const k = body.replace(new RegExp(`\\*?${unknown}$`), '')
      b = fAdd(b, sign(k ? decimalToFrac(k) : F_ONE))
    } else if (/^\d+(?:\.\d+)?$/.test(body)) {
      c = fAdd(c, sign(decimalToFrac(body)))
    } else {
      return null
    }
  }
  return { a, b, c, unknown }
}

function tryQuadratic(question: string, eq: string): Solved | null {
  try {
    const p = polyCoefs(eq)
    if (!p) return null
    const { a, b, c, unknown } = p
    if (fIsZero(a)) return trySingleEquation(question, eq.replace('^2', '')) // degenerate → linear
    const disc = fSub(fMul(b, b), fMul(frac(4n), fMul(a, c)))
    const steps = [
      `Given: ${eq.replace(/\*/g, '')}  (a = ${fStr(a)}, b = ${fStr(b)}, c = ${fStr(c)})`,
      `Discriminant: b² − 4ac = ${fStr(fMul(b, b))} − 4 × ${fStr(a)} × ${fStr(c)} = ${fStr(disc)}`
    ]
    if (fIsZero(disc)) {
      const root = fDiv(fMul(frac(-1n), b), fMul(frac(2n), a))
      const ok = fEq(fAdd(fMul(a, fMul(root, root)), fAdd(fMul(b, root), c)), F_ZERO)
      return {
        solved: true,
        kind: 'quadratic',
        unknown,
        question,
        roots: [root, root],
        answer: `${unknown} = ${fStr(root)} (repeated root — discriminant is 0)`,
        steps: [...steps, `Discriminant is 0 → one repeated root: ${unknown} = −b/2a = ${fStr(root)}`],
        verification: ok ? `Substitution: a(${fStr(root)})² + b(${fStr(root)}) + c = 0 ✓` : 'substitution failed'
      }
    }
    const negDisc = disc.n < 0n
    if (negDisc) {
      return {
        solved: true,
        kind: 'no_solution',
        question,
        answer: 'No real roots — the discriminant b² − 4ac is negative, so the equation has no real solution.',
        steps: [...steps, 'Discriminant < 0 → the parabola never crosses the x-axis → no real roots (complex roots exist but are outside Class 10 scope).'],
        verification: 'Discriminant negative — verified no real roots.'
      }
    }
    // exact rational roots require a perfect-square discriminant
    const sqrtN = bigSqrt(disc.n < 0n ? -disc.n : disc.n)
    if (sqrtN === null) return null // irrational roots → tutor model
    const sq = frac(sqrtN)
    const r1 = fDiv(fAdd(fMul(frac(-1n), b), sq), fMul(frac(2n), a))
    const r2 = fDiv(fSub(fMul(frac(-1n), b), sq), fMul(frac(2n), a))
    const ok1 = fEq(fAdd(fMul(a, fMul(r1, r1)), fAdd(fMul(b, r1), c)), F_ZERO)
    const ok2 = fEq(fAdd(fMul(a, fMul(r2, r2)), fAdd(fMul(b, r2), c)), F_ZERO)
    return {
      solved: true,
      kind: 'quadratic',
      unknown,
      question,
      roots: [r1, r2],
      answer: `${unknown} = ${fStr(r1)} or ${unknown} = ${fStr(r2)}`,
      steps: [...steps, `√discriminant = ${fStr(sq)}`, `Roots: ${unknown} = (−b ± √D)/2a → ${fStr(r1)} and ${fStr(r2)}`],
      verification:
        ok1 && ok2
          ? `Substitution of both roots into ${unknown}² term form gives 0 ✓ (factorisation check: (x − ${fStr(r1)})(x − ${fStr(r2)}) = 0)`
          : 'substitution failed'
    }
  } catch {
    return null
  }
}

function bigSqrt(n: bigint): bigint | null {
  if (n < 0n) return null
  let lo = 0n
  let hi = 1n
  while (hi * hi <= n) hi *= 2n
  while (lo + 1n < hi) {
    const mid = (lo + hi) / 2n
    if (mid * mid <= n) lo = mid
    else hi = mid
  }
  return lo * lo === n ? lo : null
}

function trySystem(question: string, eq1: string, eq2: string): Solved | null {
  try {
    const e1 = parseLinearEquation(eq1)
    const e2 = parseLinearEquation(eq2)
    const names = [...new Set([...e1.coef.keys(), ...e2.coef.keys()])]
    if (names.length !== 2) return null
    const [u, v] = names
    const a1 = e1.coef.get(u) ?? F_ZERO
    const b1 = e1.coef.get(v) ?? F_ZERO
    const c1 = e1.constant
    const a2 = e2.coef.get(u) ?? F_ZERO
    const b2 = e2.coef.get(v) ?? F_ZERO
    const c2 = e2.constant
    const det = fSub(fMul(a1, b2), fMul(a2, b1))
    const steps = [
      `Given pair: ${eq1.replace(/\*/g, '')} and ${eq2.replace(/\*/g, '')}  (unknowns: ${u}, ${v})`,
      `Elimination/Cramer setup: D = ${fStr(a1)}·${fStr(b2)} − ${fStr(a2)}·${fStr(b1)} = ${fStr(det)}`
    ]
    if (fIsZero(det)) {
      const dep = fIsZero(fSub(fMul(a1, c2), fMul(a2, c1)))
      return dep
        ? {
            solved: true,
            kind: 'infinite_solutions',
            question,
            answer: 'Infinitely many solutions — the two equations are the same line (dependent).',
            steps: [...steps, 'D = 0 and the constants are also proportional → coincident lines.'],
            verification: 'One equation is a multiple of the other — verified.'
          }
        : {
            solved: true,
            kind: 'no_solution',
            question,
            answer: 'No solution — the two lines are parallel and never meet (inconsistent pair).',
            steps: [...steps, 'D = 0 but the constants are NOT proportional → parallel lines.'],
            verification: 'Same slope, different intercepts — verified.'
          }
    }
    const du = fSub(fMul(c1, b2), fMul(c2, b1))
    const dv = fSub(fMul(a1, c2), fMul(a2, c1))
    const valU = fDiv(du, det)
    const valV = fDiv(dv, det)
    const ok1 = fEq(fAdd(fMul(a1, valU), fMul(b1, valV)), c1)
    const ok2 = fEq(fAdd(fMul(a2, valU), fMul(b2, valV)), c2)
    return {
      solved: true,
      kind: 'system',
      unknowns: [u, v],
      question,
      values: [valU, valV],
      answer: `${u} = ${fStr(valU)}, ${v} = ${fStr(valV)}`,
      steps: [
        ...steps,
        `${u} = (c₁·b₂ − c₂·b₁)/D = ${fStr(du)} ÷ ${fStr(det)} = ${fStr(valU)}`,
        `${v} = (a₁·c₂ − a₂·c₁)/D = ${fStr(dv)} ÷ ${fStr(det)} = ${fStr(valV)}`
      ],
      verification:
        ok1 && ok2
          ? `Substitution into BOTH original equations holds ✓ (${u} = ${fStr(valU)}, ${v} = ${fStr(valV)})`
          : 'substitution failed'
    }
  } catch {
    return null
  }
}
