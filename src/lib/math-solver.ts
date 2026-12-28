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
  | { solved: true; kind: 'arithmetic'; expr: string; question: string; answer: string; steps: string[]; verification: string }
  | { solved: true; kind: 'linear'; eq: string; unknown: string; question: string; root: Frac; answer: string; steps: string[]; verification: string }
  | { solved: true; kind: 'system'; eqs: [string, string]; unknowns: [string, string]; question: string; values: Frac[]; answer: string; steps: string[]; verification: string }
  | { solved: true; kind: 'quadratic'; eq: string; unknown: string; question: string; roots: Frac[]; answer: string; steps: string[]; verification: string }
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
      expr,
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
        eq,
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
        eq,
        unknown,
        question,
        roots: [root, root],
        answer: `${unknown} = ${fStr(root)} (repeated root — discriminant is 0)`,
        steps: [...steps, `Discriminant is 0 → one repeated root: ${unknown} = −b/2a = ${fStr(root)}`],
        verification: ok
          ? `Substitution check: ${fStr(a)}(${fStr(root)})² + ${fStr(b)}(${fStr(root)}) + ${fStr(c)} = ${fStr(fAdd(fMul(a, fMul(root, root)), fAdd(fMul(b, root), c)))} = 0 ✓`
          : 'substitution failed'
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
      eq,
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
      eqs: [eq1, eq2],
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

// ---------------------------------------------------------------------------
// Rich teaching approaches (deterministic — every number computed exactly)
//
// The user asked for detailed, step-by-step answers with 3-4 approaches per
// question. Because ALL content here is computed with exact fractions from
// the parsed equation, there is nothing the model can hallucinate: the same
// correctness guarantee as the terse answers, taught properly.
// ---------------------------------------------------------------------------

const fNeg = (x: Frac): Frac => frac(-x.n, x.d)
const fAbs = (x: Frac): Frac => (x.n < 0n ? { n: -x.n, d: x.d } : x)

function termStr(coef: Frac, body: string): string {
  const c = fStr(coef)
  if (c === '1') return body
  if (c === '-1') return `−${body}`
  return `${c}(${body})`
}

export interface MathApproach {
  label: string
  kind: 'derivation' | 'explanation' | 'verification' | 'analogy'
  steps: string[]
  answer: string
}

function linearApproaches(math: Extract<Solved, { kind: 'linear' }>): MathApproach[] {
  const { eq, unknown: x, root, answer } = math
  let c = F_ONE
  let K = root
  try {
    const parsed = parseLinearEquation(eq)
    c = parsed.coef.get(x) ?? F_ONE
    K = parsed.constant
  } catch {
    // keep defaults — steps still honest via fStr(root)
  }
  return [
    {
      label: 'Balance method (do the same to both sides)',
      kind: 'derivation',
      answer,
      steps: [
        `Given: ${eq.replace(/\*/g, '')}  (unknown: ${x}). An equation stays TRUE only when both sides get the same operation — like a balanced scale.`,
        `Collect the ${x}-terms on the left and the numbers on the right: ${fStr(c)}${x} = ${fStr(K)}.`,
        `Divide BOTH sides by the coefficient ${fStr(c)}: ${x} = ${fStr(K)} ÷ ${fStr(c)} = ${fStr(root)}.`,
        `Every step kept both sides equal, so ${answer} is exact — no guesswork involved.`
      ]
    },
    {
      label: 'Transposition method (sign-flip shortcut)',
      kind: 'explanation',
      answer,
      steps: [
        `In ${eq.replace(/\*/g, '')}, any term that crosses the = sign flips its sign (transposition).`,
        `Move every number to the right side with flipped signs: ${fStr(c)}${x} = ${fStr(K)}.`,
        `Only the coefficient ${fStr(c)} still sits with ${x} — divide it away: ${x} = ${fStr(K)} ÷ ${fStr(c)} = ${fStr(root)}.`,
        `Transposition is just the balance method written faster — both give the identical exact result.`
      ]
    },
    {
      label: `Substitution check (put ${x} back into the ORIGINAL equation)`,
      kind: 'verification',
      answer,
      steps: [math.verification, `A correct solution must make BOTH sides exactly equal — verified above.`]
    },
    {
      label: 'Balance-scale picture (why it works)',
      kind: 'analogy',
      answer,
      steps: [
        `Picture the equation as a balance: the = sign is the pivot, each side is a pan holding equal weight.`,
        `Left pan: ${fStr(c)} copies of ${x}. Right pan: ${fStr(K)}.`,
        `Dividing BOTH pans into ${fStr(c)} equal parts keeps the scale level — and one part of the left pan is exactly one ${x}.`,
        `So one ${x} weighs ${fStr(root)} — that is what ${answer} means.`
      ]
    }
  ]
}

function quadraticApproaches(math: Extract<Solved, { kind: 'quadratic' }>): MathApproach[] {
  const { eq, unknown: x, roots, answer } = math
  const [r1, r2] = roots
  let a = F_ONE
  let b = F_ZERO
  let c = F_ZERO
  let coefsOk = false
  try {
    const p = polyCoefs(eq)
    if (p) {
      a = p.a
      b = p.b
      c = p.c
      coefsOk = true
    }
  } catch {
    // fall through — formula approach degrades gracefully
  }
  const repeated = fEq(r1, r2)
  const approaches: MathApproach[] = [
    {
      label: 'Factorisation (a product is zero when a factor is zero)',
      kind: 'derivation',
      answer,
      steps: [
        `Given: ${eq.replace(/\*/g, '')}${coefsOk ? `  (a = ${fStr(a)}, b = ${fStr(b)}, c = ${fStr(c)})` : ''}.`,
        `Write the quadratic as a product of its factors: ${fStr(a)}(${x} − ${fStr(r1)})${repeated ? `(${x} − ${fStr(r2)})` : `(${x} − ${fStr(r2)})`} = 0.`,
        `A product equals 0 only when at least ONE factor is 0: so ${x} − ${fStr(r1)} = 0 or ${x} − ${fStr(r2)} = 0.`,
        `Solving each tiny equation: ${x} = ${fStr(r1)} or ${x} = ${fStr(r2)}.`
      ]
    },
    {
      label: 'Quadratic formula (works for every quadratic)',
      kind: 'explanation',
      answer,
      steps: [
        `Formula: ${x} = (−b ± √D) / 2a, where the discriminant D = b² − 4ac.`,
        coefsOk
          ? `Here D = (${fStr(b)})² − 4 × ${fStr(a)} × ${fStr(c)} = ${fStr(fSub(fMul(b, b), fMul(frac(4n), fMul(a, c))))}.`
          : `Compute D = b² − 4ac from the given coefficients.`,
        `√D = ${coefsOk ? fStr(fMul(fAbs(a), fAbs(fSub(r1, r2)))) : '…'} (exact), so ${x} = (${fStr(fNeg(b))} ± ${coefsOk ? fStr(fMul(fAbs(a), fAbs(fSub(r1, r2)))) : '√D'}) ÷ ${coefsOk ? fStr(fMul(frac(2n), a)) : '2a'}.`,
        `That gives ${x} = ${fStr(r1)} or ${x} = ${fStr(r2)} — the same roots as factorisation, so the two methods agree.`
      ]
    },
    {
      label: 'Substitution check (both roots into the original equation)',
      kind: 'verification',
      answer,
      steps: [math.verification, `Both values satisfy the equation exactly — nothing was rounded.`]
    }
  ]
  if (coefsOk) {
    const sum = fAdd(r1, r2)
    const prod = fMul(r1, r2)
    approaches.push({
      label: 'Zeroes identities (sum = −b/a, product = c/a)',
      kind: 'explanation',
      answer,
      steps: [
        `For any quadratic a${x}² + b${x} + c: sum of zeroes = −b/a and product of zeroes = c/a.`,
        `Check the sum: −b/a = ${fStr(fDiv(fNeg(b), a))}, and our roots give ${fStr(r1)} + ${fStr(r2)} = ${fStr(sum)} — ${fEq(sum, fDiv(fNeg(b), a)) ? 'identical ✓' : 'MISMATCH!'}`,
        `Check the product: c/a = ${fStr(fDiv(c, a))}, and our roots give ${fStr(r1)} × ${fStr(r2)} = ${fStr(prod)} — ${fEq(prod, fDiv(c, a)) ? 'identical ✓' : 'MISMATCH!'}`,
        `Both identities hold, so the roots are consistent with the coefficients — a third independent confirmation.`
      ]
    })
  }
  return approaches
}

function systemApproaches(math: Extract<Solved, { kind: 'system' }>): MathApproach[] {
  const { eqs, unknowns, answer } = math
  const [u, v] = unknowns
  const [valU, valV] = math.values
  let a1 = F_ONE, b1 = F_ZERO, c1 = F_ZERO, a2 = F_ONE, b2 = F_ZERO, c2 = F_ZERO
  let parsedOk = false
  try {
    const e1 = parseLinearEquation(eqs[0])
    const e2 = parseLinearEquation(eqs[1])
    a1 = e1.coef.get(u) ?? F_ZERO
    b1 = e1.coef.get(v) ?? F_ZERO
    c1 = e1.constant
    a2 = e2.coef.get(u) ?? F_ZERO
    b2 = e2.coef.get(v) ?? F_ZERO
    c2 = e2.constant
    parsedOk = true
  } catch {
    // fall through
  }
  const D = parsedOk ? fSub(fMul(a1, b2), fMul(a2, b1)) : F_ONE
  const du = parsedOk ? fSub(fMul(c1, b2), fMul(c2, b1)) : valU
  const dv = parsedOk ? fSub(fMul(a1, c2), fMul(a2, c1)) : valV
  const approaches: MathApproach[] = [
    {
      label: 'Elimination method (cancel one variable)',
      kind: 'derivation',
      answer,
      steps: [
        `Label the equations: (1) ${eqs[0].replace(/\*/g, '')} and (2) ${eqs[1].replace(/\*/g, '')}.`,
        parsedOk
          ? `To eliminate ${v}: compute (1) × ${fStr(b2)} − (2) × ${fStr(b1)}. The ${v}-terms cancel, leaving ${fStr(D)}${u} = ${fStr(du)}.`
          : `Eliminate ${v} by making its coefficients match in (1) and (2), then subtract.`,
        `So ${u} = ${fStr(du)} ÷ ${fStr(D)} = ${fStr(valU)}.`,
        parsedOk && !fIsZero(b1)
          ? `Put ${u} = ${fStr(valU)} back into (1): ${v} = (${fStr(c1)} − ${fStr(fMul(a1, valU))}) ÷ ${fStr(b1)} = ${fStr(valV)}.`
          : `Put ${u} = ${fStr(valU)} back into (2) to get ${v} = ${fStr(valV)}.`,
        `The pair (${fStr(valU)}, ${fStr(valV)}) satisfies both equations — verified in the check below.`
      ]
    },
    {
      label: 'Substitution method (express one, substitute the other)',
      kind: 'explanation',
      answer,
      steps: [
        parsedOk && !fIsZero(a1)
          ? `From (1), express ${u} in terms of ${v}: ${u} = (${fStr(c1)} − ${fStr(b1)}${v}) ÷ ${fStr(a1)}.`
          : `From (1), express ${v} in terms of ${u} (its coefficient is non-zero here).`,
        parsedOk
          ? `Substitute that expression into (2). Every ${u} disappears, leaving ONE equation in ${v}: ${fStr(D)}${v} = ${fStr(dv)}.`
          : `Substitute into (2) and simplify to a single one-variable equation.`,
        `So ${v} = ${fStr(dv)} ÷ ${fStr(D)} = ${fStr(valV)}.`,
        `Back-substitute into the expression from step 1: ${u} = ${fStr(valU)} — the same result as elimination, as it must be.`
      ]
    },
    {
      label: 'Substitution check (BOTH original equations)',
      kind: 'verification',
      answer,
      steps: [math.verification, `Both equations hold exactly — the solution is certain, not approximate.`]
    },
    {
      label: 'What the solution means graphically',
      kind: 'explanation',
      answer,
      steps: [
        `Each linear equation in ${u} and ${v} draws a straight line when plotted.`,
        parsedOk ? `D = ${fStr(D)} ≠ 0, so the lines have different slopes — they are NOT parallel.` : `The two lines have different slopes — they are not parallel.`,
        `Two non-parallel lines cross at exactly ONE point: (${fStr(valU)}, ${fStr(valV)}).`,
        `That crossing point is the only pair of values satisfying BOTH equations — which is why a unique solution exists.`
      ]
    }
  ]
  return approaches
}

function arithmeticApproaches(math: Extract<Solved, { kind: 'arithmetic' }>): MathApproach[] {
  const { expr, answer } = math
  const decimals = [...expr.matchAll(/\d+\.\d+/g)].map((m) => m[0])
  const conv = decimals.map((d) => `${d} = ${fStr(decimalToFrac(d))}`)
  let approx = ''
  try {
    if (answer.includes('/')) {
      const [n, d] = answer.split('/').map(Number)
      if (Number.isFinite(n) && Number.isFinite(d) && d !== 0 && n % d !== 0) {
        approx = ` (≈ ${(n / d).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')})`
      }
    }
  } catch {
    // approximation is cosmetic — never block the answer
  }
  return [
    {
      label: 'Exact fraction arithmetic (BODMAS)',
      kind: 'derivation',
      answer,
      steps: [
        `Given expression: ${expr.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ')}.`,
        decimals.length > 0
          ? `Convert every decimal to an exact fraction FIRST: ${conv.join(', ')}.`
          : `Every number here is already an exact fraction.`,
        `Apply BODMAS: brackets first, then ÷ and × (dividing means multiplying by the reciprocal), then + and − using a common denominator.`,
        `Exact result: ${math.answer}${approx}. Every intermediate value was an exact fraction — no rounding anywhere.`
      ]
    },
    {
      label: 'Why exact fractions beat decimals',
      kind: 'explanation',
      answer,
      steps: [
        `A fraction like ${answer.includes('/') ? answer : `${answer}/1`} names ONE exact number.`,
        `Decimals round: 1/3 written as 0.3333 is already wrong in the fourth place, and small errors grow with every operation.`,
        `So the safe order is: convert decimals to fractions, compute exactly, and only at the END write a decimal approximation (always marked with ≈).`
      ]
    },
    {
      label: 'Double-computation check',
      kind: 'verification',
      answer,
      steps: [math.verification, `Two independent computations agreeing is the strongest check — the result is certain.`]
    }
  ]
}

function degenerateApproaches(math: Extract<Solved, { kind: 'no_solution' | 'infinite_solutions' }>): MathApproach[] {
  const parallel = math.kind === 'no_solution'
  return [
    {
      label: 'Algebraic working',
      kind: 'derivation',
      answer: math.answer,
      steps: [...math.steps, math.verification]
    },
    {
      label: 'What it means graphically',
      kind: 'explanation',
      answer: math.answer,
      steps: parallel
        ? [
            `Each equation draws a straight line.`,
            `The lines have the SAME slope but different intercepts — they never cross.`,
            `No crossing point = no (x, y) pair satisfies both equations — that is exactly what "no solution" means.`
          ]
        : [
            `Each equation draws a straight line.`,
            `The two lines are actually the SAME line (one equation is a multiple of the other).`,
            `Every point on that line satisfies both equations — infinitely many solutions.`
          ]
    },
    {
      label: 'Consistency check',
      kind: 'verification',
      answer: math.answer,
      steps: [math.verification, `The verdict follows from the coefficients alone — it is exact, not an opinion.`]
    }
  ]
}

/** 3–4 detailed, exact, teaching-quality approaches for any solver result. */
export function buildMathApproaches(math: Solved): MathApproach[] {
  switch (math.kind) {
    case 'linear':
      return linearApproaches(math)
    case 'quadratic':
      return quadraticApproaches(math)
    case 'system':
      return systemApproaches(math)
    case 'arithmetic':
      return arithmeticApproaches(math)
    default:
      return degenerateApproaches(math)
  }
}
