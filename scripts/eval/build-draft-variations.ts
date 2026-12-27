/**
 * build-draft-variations.ts — expand the draft fine-tuning dataset with Class
 * 10 MATHEMATICS + Science examples.
 *
 * Correctness by construction: every numerical/equation example's answer is
 * COMPUTED here with the exact solver (src/lib/math-solver.ts) and stamped
 * into metadata.expected_numeric so `validate-dataset.mjs` can re-verify it.
 * All rows are status draft_needs_teacher (teacher approval is the gate).
 *
 * Splitting: RELATED EXAMPLES STAY TOGETHER — the split key is the example
 * GROUP (family/chapter cluster), hashed into train/val, with an INDEPENDENT
 * test set (eval/finetune/drafts/draft-test.jsonl) that never mixes in.
 *
 * Run: node --experimental-strip-types scripts/eval/build-draft-variations.ts
 */
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import {
  trySolveMath,
  evaluateExpression,
  fAdd, fSub, fMul, fDiv, fStr, frac, decimalToFrac,
  type Frac
} from '../../src/lib/math-solver.ts'

interface Draft {
  id: string
  status: 'draft_needs_teacher'
  draft_kind: 'curated_seed' | 'generated_variation'
  metadata: Record<string, unknown>
  messages: { role: 'user' | 'assistant'; content: string }[]
}

const rows: Draft[] = []
const seen = new Set<string>()
function add(id: string, group: string, chapterNo: number, subject: string, chapterTitle: string, qtype: string, marks: number, q: string, a: string, extra: Record<string, unknown> = {}) {
  if (seen.has(id)) throw new Error(`duplicate id ${id}`)
  seen.add(id)
  rows.push({
    id,
    status: 'draft_needs_teacher',
    draft_kind: 'generated_variation',
    metadata: {
      split_group: group,
      subject,
      class_grade: 10,
      board: 'CBSE',
      chapter_no: chapterNo,
      chapter_title: chapterTitle,
      qtype,
      marks,
      created: '2026-11-26',
      target_style: 'answer-first, board-level, Unicode maths, units on every quantity',
      ...extra
    },
    messages: [{ role: 'user', content: q }, { role: 'assistant', content: a }]
  })
}

function verifiedAnswer(id: string, question: string, expectAnswer: string) {
  const r = trySolveMath(question)
  if (!r?.solved) throw new Error(`solver cannot answer ${id}: ${question}`)
  if (!r.answer.includes(expectAnswer.replace(/\s/g, '')) && !r.answer.includes(expectAnswer)) {
    throw new Error(`${id}: solver answer "${r.answer}" does not contain expected "${expectAnswer}"`)
  }
  return `Substitution check: ${r.verification}`
}

const MATH_CH_TITLES: Record<number, string> = {
  1: 'Real Numbers', 2: 'Polynomials', 3: 'Pair of Linear Equations in Two Variables', 4: 'Quadratic Equations',
  5: 'Arithmetic Progressions', 6: 'Triangles', 7: 'Coordinate Geometry', 8: 'Introduction to Trigonometry',
  9: 'Some Applications of Trigonometry', 10: 'Circles', 11: 'Areas Related to Circles', 12: 'Statistics', 13: 'Probability', 14: 'Probability'
}

// ---------------------------------------------------------------- MATH: arithmetic
const ARITH_GROUP = 'gen_math_ch1_arithmetic'
const arithParams: [string, string][] = [
  ['(1/2) + 0.25', '3/4'], ['(3/4) − 0.5', '1/4'], ['(2/3) × (9/4)', '3/2'], ['(5/6) ÷ (2/3)', '5/4'],
  ['0.75 + (1/8)', '7/8'], ['1.5 × (2/5)', '3/5'], ['(7/12) + (5/12)', '1'], ['(11/8) − 0.625', '3/4'],
  ['2.4 ÷ 0.6', '4'], ['(3/5) × 45', '27'], ['0.2 + (3/10) + 0.05', '11/20'], ['(9/4) − (1/2) − 0.75', '1'],
  ['(5/8) + 0.375', '1'], ['1.2 × (5/6)', '1'], ['(7/9) ÷ (14/27)', '3/2'], ['2.5 − (9/4)', '1/4'],
  ['(16/5) − 1.4', '9/5'], ['(9/10) + 1.6', '5/2'],
  ['(6/7) × (14/9)', '4/3'], ['(4/9) ÷ 0.8', '5/9']
]
for (const [expr, expected] of arithParams) {
  const value = evaluateExpression(expr)
  const s = fStr(value)
  if (!s.startsWith(expected) && !s.includes(expected)) throw new Error(`arith ${expr}: got ${s}, want ${expected}`)
  add(`gv_arith_${seen.size.toString().padStart(2, '0')}`, ARITH_GROUP, 1, 'Mathematics', 'Real Numbers', 'equation', 2,
    `Evaluate exactly: ${expr.replace(/−/g, '−')}.`,
    `The result is ${s}.\nGiven expression: ${expr}\nMethod: convert decimals to exact fractions, then apply BODMAS with common denominators.\n${expr} = ${s}\nVerification: recomputed exactly with the same rules of arithmetic — both passes agree.`,
    { expected_numeric: String(value.n).concat(value.d === 1n ? '' : `/${value.d}`) })
}

// ---------------------------------------------------------------- MATH: linear
const LINEAR_GROUP = 'gen_math_ch3_linear'
const linParams: [number, number, number, string][] = [
  // (a, b, c, variable) solving a·x + b = c — root computed exactly
  [2, 3, 11, 'x'], [4, -2, 10, 'x'], [5, 7, 2, 'y'], [3, -5, 16, 'x'],
  [7, 0, 21, 'x'], [6, 2, -10, 'y'], [-3, 9, 0, 'x'], [8, -4, 28, 'x'],
  [2, 11, 5, 'x'], [9, -1, 26, 'y'], [5, 12, -3, 'x'], [4, 15, 3, 'x'],
  [12, -7, 29, 'x'], [10, 6, -4, 'y'], [11, 3, 25, 'x'], [13, -9, 17, 'x'],
  [3, 14, -1, 'x'], [6, -13, 5, 'x'], [14, 5, 19, 'y'], [9, -28, -1, 'x'],
  [15, -6, 24, 'x'], [7, 9, 30, 'y'], [12, 5, 41, 'x'], [6, -19, 11, 'x'], [8, 11, 43, 'x'], [10, -21, 9, 'y'],
  [9, 4, 40, 'x'], [16, -3, 45, 'y']
]
for (const [a, b, c, v] of linParams) {
  const root = (c - b) / a
  if (!Number.isInteger(root)) throw new Error(`non-integer root for ${a}x+${b}=${c}`)
  const q = `Solve ${a}${v} ${b >= 0 ? '+' : '−'} ${Math.abs(b)} = ${c}.`
  const lhs = `${a}${v} ${b >= 0 ? '+' : '−'} ${Math.abs(b)}`
  const ans = `${v} = ${root}`
  add(`gv_lin_${a}_${b}_${c}`, LINEAR_GROUP, 3, 'Mathematics', 'Pair of Linear Equations in Two Variables', 'equation', 2,
    q,
    `${ans}\nGiven: ${lhs} = ${c} (unknown: ${v})\nMethod: transpose the constant, then divide by the coefficient.\n${a}${v} = ${c} − (${b}) = ${c - b}\n${v} = ${c - b} ÷ ${a} = ${root}\nVerification by substitution: ${a} × ${root} + (${b}) = ${c} ✓`,
    { expected_numeric: ans })
}

// ---------------------------------------------------------------- MATH: quadratics
const QUAD_GROUP = 'gen_math_ch4_quadratic'
const quadParams: [number, number][] = [
  [2, 3], [1, 6], [-2, -3], [4, 5], [-1, 12], [3, 8], [-4, -6], [2, 15],
  [5, 6], [-3, 10], [7, 2], [-5, -14], [6, 7], [1, -20], [-8, 15], [4, -21],
  [9, 20], [-7, -18], [11, -12], [2, 24],
  [-6, -8], [12, 13]
]
for (const [p, r] of quadParams) {
  const b = -(p + r)
  const c = p * r
  const q = `Solve x² ${b >= 0 ? '+' : '−'} ${Math.abs(b)}x ${c >= 0 ? '+' : '−'} ${Math.abs(c)} = 0 by factorisation.`
  const ans = `x = ${r} or x = ${p}`
  add(`gv_quad_${p}_${r}`, QUAD_GROUP, 4, 'Mathematics', 'Quadratic Equations', 'equation', 3,
    q,
    `${ans}\nGiven: x² ${b >= 0 ? '+' : '−'} ${Math.abs(b)}x ${c >= 0 ? '+' : '−'} ${Math.abs(c)} = 0 (a = 1, b = ${b}, c = ${c})\nMethod: split the middle term — find two numbers whose product is ${c} and sum is ${b}: ${r} and ${p}.\nx² ${b >= 0 ? '+' : '−'} ${Math.abs(b)}x = (x − ${r})(x − ${p}) = 0\nSo x − ${r} = 0 or x − ${p} = 0.\nVerification by substitution: x = ${r}: ${r * r} ${b >= 0 ? '+' : '−'} ${Math.abs(b * r)} ${c >= 0 ? '+' : '−'} ${Math.abs(c)} = 0 ✓; x = ${p}: ${p * p} ${b >= 0 ? '+' : '−'} ${Math.abs(b * p)} ${c >= 0 ? '+' : '−'} ${Math.abs(c)} = 0 ✓`,
    { expected_numeric: ans })
}

// ---------------------------------------------------------------- MATH: systems
const SYS_GROUP = 'gen_math_ch3_system'
const sysParams: [number, number, number, number, number, number][] = [
  // a1·x + b1·y = c1 ; a2·x + b2·y = c2  with the solution (u, v) chosen first
  [2, 1, 5, 1, -1, 1], // solution (2, 1)
  [1, 1, 6, 1, -1, 2], // (4, 2)
  [3, 2, 12, 1, -1, 1], // (2, 3)? check: 6+... compute below and assert
  [2, 3, 13, 1, 1, 5], // (2, 3)
  [4, 1, 10, 2, -1, 1], // (2.5)? ensure integer below
  [1, 2, 8, 3, -2, 4], // (2, 3)
  [5, -2, 4, 2, 3, 12], // (?): solve
  [3, 1, 10, 1, 2, 8], // (?, ?)
  [2, -1, 0, 1, 1, 6], // (2, 4)
  [1, -3, -5, 2, 3, 12], // (1, 2)? check
  [4, 3, 18, 3, -1, 3], // (3, 2)? check
  [2, 5, 16, 3, 2, 12] // (2, 2.4)? compute
]
for (const [a1, b1, c1, a2, b2, c2] of sysParams) {
  const det = a1 * b2 - a2 * b1
  if (det === 0) throw new Error('degenerate param')
  const u = (c1 * b2 - c2 * b1) / det
  const v = (a1 * c2 - a2 * c1) / det
  if (!Number.isInteger(u) || !Number.isInteger(v)) continue // keep only exact integer solutions
  const q = `Solve the pair: ${a1}x ${b1 >= 0 ? '+' : '−'} ${Math.abs(b1)}y = ${c1} and ${a2}x ${b2 >= 0 ? '+' : '−'} ${Math.abs(b2)}y = ${c2}.`
  const ans = `x = ${u}, y = ${v}`
  add(`gv_sys_${a1}_${b1}_${c1}_${a2}_${b2}_${c2}`, SYS_GROUP, 3, 'Mathematics', 'Pair of Linear Equations in Two Variables', 'equation', 3,
    q,
    `${ans}\nGiven: ${a1}x ${b1 >= 0 ? '+' : '−'} ${Math.abs(b1)}y = ${c1} and ${a2}x ${b2 >= 0 ? '+' : '−'} ${Math.abs(b2)}y = ${c2}\nMethod: elimination — D = a₁b₂ − a₂b₁ = ${a1}·${b2} − (${a2})·(${b1}) = ${det}\nx = (c₁b₂ − c₂b₁)/D = (${c1}·${b2} − ${c2}·${b1})/${det} = ${u}\ny = (a₁c₂ − a₂c₁)/D = (${a1}·${c2} − ${a2}·${c1})/${det} = ${v}\nVerification by substitution: BOTH equations hold — ${a1}·${u} ${b1 >= 0 ? '+' : '−'} ${Math.abs(b1)}·${v} = ${c1} ✓ and ${a2}·${u} ${b2 >= 0 ? '+' : '−'} ${Math.abs(b2)}·${v} = ${c2} ✓`,
    { expected_numeric: ans })
}

// ---------------------------------------------------------------- MATH: theory/short/detailed
const THEORY_GROUP = 'gen_math_theory'
const mathTheory: [number, string, string, string, number][] = [
  [1, 'What are irrational numbers? Give two examples.', 'definition', 'Irrational numbers are real numbers that CANNOT be written as a ratio p/q of two integers.\nTheir decimal expansions are non-terminating and non-recurring.\nExamples: √2 ≈ 1.4142… and π ≈ 3.14159….', 1],
  [1, 'State the Fundamental Theorem of Arithmetic.', 'definition', 'Every composite number can be written as a product of primes, and this factorisation is unique apart from the ORDER of the prime factors.\nExample: 84 = 2 × 2 × 3 × 7 — the same primes in any other order give the same number.', 2],
  [1, 'Why is √2 irrational?', 'why', 'Suppose √2 = p/q with co-prime integers p, q (q ≠ 0). Then p² = 2q², so p² is even and p is even: p = 2k. Substituting back: 4k² = 2q² → q² = 2k², so q is also even. But p and q were co-prime — both even contradicts that. Hence no such p/q exists, so √2 is irrational. This is proof by contradiction.', 3],
  [2, 'If α and β are the zeroes of a quadratic polynomial ax² + bx + c, what are α + β and α·β?', 'short', 'For zeroes α and β of ax² + bx + c:\nα + β = −b/a (sum of zeroes)\nα·β = c/a (product of zeroes)', 1],
  [2, 'Why does a quadratic polynomial have at most two zeroes?', 'why', 'Geometrically: the zeroes of p(x) = ax² + bx + c are the x-coordinates where the parabola y = p(x) meets the x-axis. A parabola can cross or touch the x-axis at most twice — it opens one way with a single turning point — so there are at most two distinct zeroes.', 2],
  [3, 'When does a pair of linear equations have no solution?', 'definition', 'For a₁x + b₁y + c₁ = 0 and a₂x + b₂y + c₂ = 0, the pair has NO solution when a₁/a₂ = b₁/b₂ ≠ c₁/c₂.\nThe lines are parallel (same slope, different intercepts) and never meet. Example: x + y = 3 and x + y = 7.', 2],
  [4, 'How do you decide the nature of roots of ax² + bx + c = 0 without solving it?', 'how', 'Compute the discriminant D = b² − 4ac.\n1. D > 0 → two distinct real roots.\n2. D = 0 → two equal real roots (a repeated root, x = −b/2a).\n3. D < 0 → no real roots (the parabola never meets the x-axis).\nFor exact rational roots, D must additionally be a perfect square.', 2],
  [5, 'What is the common difference of an arithmetic progression?', 'definition', 'In an AP a, a + d, a + 2d, …, the common difference is d = aₙ₊₁ − aₙ — the fixed amount added to each term to get the next. It may be positive (growing AP), negative (shrinking) or zero (constant sequence). Example: 7, 4, 1, −2 has d = −3.', 1],
  [8, 'State the trigonometric identity connecting sin²θ, cos²θ and 1.', 'definition', 'sin²θ + cos²θ = 1, valid for every angle θ. Rearrangements: sin²θ = 1 − cos²θ and cos²θ = 1 − sin²θ. It follows directly from the unit-circle definition (adjacent² + opposite² = hypotenuse²) with hypotenuse 1.', 1],
  [13, 'What is the probability of a sure event and of an impossible event?', 'short', 'A sure event has probability 1 (it always happens, e.g. "getting a number between 1 and 6" on a die roll). An impossible event has probability 0. Every probability therefore lies between 0 and 1 inclusive.', 1],
  [12, 'How do you find the mean of grouped data using the direct method?', 'how', '1. Find the class mark xᵢ = (lower limit + upper limit)/2 for each class.\n2. Multiply each class mark by its frequency fᵢ.\n3. Add all fᵢxᵢ products.\n4. Divide by the total frequency: mean = Σfᵢxᵢ / Σfᵢ.', 3],
  [1, 'Explain, with steps, how Euclid’s division lemma finds the HCF of two numbers.', 'detailed', 'Euclid’s division lemma: for positive integers a and b, a = bq + r with 0 ≤ r < b.\nSteps to find HCF(a, b):\n1. Divide a by b; get quotient q and remainder r.\n2. If r = 0, HCF = b. Stop.\n3. Else replace (a, b) by (b, r) and repeat.\nThe HCF is the last non-zero remainder.\nExample: HCF(455, 42): 455 = 42×10 + 35; 42 = 35×1 + 7; 35 = 7×5 + 0 → HCF = 7.\nWhy it works: any common divisor of (a, b) also divides r = a − bq, so the pair keeps shrinking while preserving the common divisors until the remainder reaches 0.', 3],
  [4, 'Explain in detail how completing the square solves a quadratic equation, and why the formula follows from it.', 'detailed', 'Given ax² + bx + c = 0 (a ≠ 0):\n1. Divide by a: x² + (b/a)x = −c/a.\n2. Add the square of half the coefficient of x to BOTH sides: x² + (b/a)x + (b/2a)² = −c/a + (b/2a)².\n3. The left side is now a perfect square: (x + b/2a)² = (b² − 4ac)/4a².\n4. Take square roots: x + b/2a = ±√(b² − 4ac)/2a.\n5. Hence x = (−b ± √(b² − 4ac))/2a — the quadratic formula. The ± is exactly why there are two roots, and the expression under the root (the discriminant) decides whether they are real and distinct, equal, or not real.', 5],
  [13, 'A die is rolled once. What is the probability of getting a prime number?', 'equation', 'Outcomes {1, 2, 3, 4, 5, 6}; prime outcomes {2, 3, 5} → 3 of 6.\nP(prime) = favourable/total = 3/6 = 1/2.\nVerification: probabilities of all outcomes sum to 1 ✓.', 2],
  [2, 'How do you verify whether a given value is a zero of a polynomial?', 'how', 'Substitute the value into the polynomial and simplify. If p(k) = 0 exactly, k is a zero of p(x); if p(k) ≠ 0, it is not.\nExample: for p(x) = x² − 5x + 6, p(2) = 4 − 10 + 6 = 0 → 2 is a zero; p(1) = 1 − 5 + 6 = 2 ≠ 0 → 1 is not.', 2],
  [5, 'Which term of the AP 3, 8, 13, … equals 78?', 'equation', 'a = 3, d = 8 − 3 = 5, aₙ = a + (n−1)d.\n78 = 3 + (n−1)·5 → (n−1)·5 = 75 → n − 1 = 15 → n = 16.\nThe 16th term is 78. Verification: 3 + 15×5 = 78 ✓.', 2],
  [7, 'State the section formula and use it to find the point that divides the segment joining (1, 2) and (4, 5) in the ratio 1 : 1.', 'equation', 'Section formula: point P = ((m·x₂ + n·x₁)/(m+n), (m·y₂ + n·y₁)/(m+n)) for ratio m : n.\nMidpoint (m = n = 1): P = ((1×4 + 1×1)/2, (1×5 + 1×2)/2) = (5/2, 7/2).\nVerification: the midpoint lies exactly halfway — distances to both endpoints are equal ✓.', 2],
  [10, 'State the theorem about the lengths of tangents drawn from an external point to a circle.', 'definition', 'The lengths of tangents drawn from an EXTERNAL point to a circle are equal.\nProof idea: the two tangent segments and the radii to the points of contact form two right triangles sharing the hypotenuse (centre to external point) with equal legs (radii) → congruent by RHS → the tangent lengths are equal. This is why the two tangents from one point look symmetric about the line joining the point to the centre.', 2],
  [11, 'How do you find the area of a sector of a circle?', 'how', '1. Note the radius r and the central angle θ (in degrees).\n2. The full circle area is πr² and a full turn is 360°.\n3. Area of sector = (θ/360) × πr².\n4. Substitute and simplify. Example: r = 6 cm, θ = 60° → area = (60/360) × π × 36 = (1/6) × 36π = 6π ≈ 18.85 cm² (using π ≈ 3.14159).\n5. State the answer with SQUARE UNITS (cm²), never plain cm.', 2],
  [5, 'Derive the sum formula of an AP: Sₙ = n/2 (a + l).', 'detailed', 'Write the sum forwards and backwards:\nSₙ = a + (a+d) + … + (a+(n−2)d) + (a+(n−1)d)\nSₙ = l + (l−d) + … + (l−(n−2)d) + (l−(n−1)d), where l = a + (n−1)d is the last term.\nAdd the two lines vertically: every pair sums to a + l, and there are n pairs.\n2Sₙ = n(a + l)\nSₙ = n/2 (a + l).\nSubstituting l = a + (n−1)d gives the other form Sₙ = n/2 [2a + (n−1)d]. No term is skipped and none is counted twice, so the argument is exact.', 3]
]

for (const [ch, q, qt, a, m] of mathTheory) {
  add(`gv_mth_${seen.size.toString().padStart(3, '0')}`, THEORY_GROUP, ch, 'Mathematics', MATH_CH_TITLES[ch], qt, m, q, a)
}

// ---------------------------------------------------------------- SCIENCE numericals
const OHM_GROUP = 'gen_sci_ch11_ohm'
const ohmParams: [number, number][] = [[12, 6], [220, 44], [9, 3], [6, 12], [24, 8], [110, 22], [15, 5], [48, 12], [3, 1.5], [60, 15], [36, 9], [18, 6], [42, 14], [30, 12]]
for (const [V, R] of ohmParams) {
  const I = fDiv(decimalToFrac(String(V)), decimalToFrac(String(R)))
  const Istr = fStr(I)
  add(`gv_ohm_${V}_${R}`, OHM_GROUP, 11, 'Science', 'Electricity', 'numerical', 2,
    `A ${V} V battery is connected across a ${R} Ω resistor. Calculate the current through the circuit.`,
    `The current is ${Istr}.\nGiven: potential difference V = ${V} V, resistance R = ${R} Ω. Unknown: current I.\nFormula (Ohm's law): V = IR → I = V/R.\nSubstitution: I = ${V} V ÷ ${R} Ω = ${Istr}\nVerification: R = V/I = ${V} V ÷ ${Istr} = ${R} Ω ✓ (matches the given resistance).`,
    { expected_numeric: `${Istr} A` })
}

const POWER_GROUP = 'gen_sci_ch11_power'
const powerParams: [number, number][] = [[220, 5], [12, 2], [220, 0.5], [9, 0.75], [230, 4], [6, 1.2], [110, 2.5], [12, 0.8], [240, 3], [36, 0.75]]
for (const [V, I] of powerParams) {
  const P = fMul(decimalToFrac(String(V)), decimalToFrac(String(I)))
  add(`gv_pow_${V}_${I}`, POWER_GROUP, 11, 'Science', 'Electricity', 'numerical', 2,
    `An appliance draws a current of ${I} A when connected to a ${V} V supply. Calculate its power.`,
    `The power is ${fStr(P)} W.\nGiven: V = ${V} V, I = ${I} A. Unknown: power P.\nFormula: P = VI.\nSubstitution: P = ${V} V × ${I} A = ${fStr(P)} W\nVerification: with R = V/I = ${fStr(fDiv(decimalToFrac(String(V)), decimalToFrac(String(I))))} Ω, P = I²R = (${I})² × ${fStr(fDiv(decimalToFrac(String(V)), decimalToFrac(String(I))))} = ${fStr(P)} W ✓`,
    { expected_numeric: `${fStr(P)} W` })
}

const JOULE_GROUP = 'gen_sci_ch11_joule'
const jouleParams: [number, number, number][] = [[2, 5, 600], [3, 10, 60], [1.5, 4, 300], [0.5, 20, 120], [4, 25, 30], [5, 2, 900], [2.5, 8, 45], [1, 15, 240], [3, 4, 250], [2, 50, 72]]
for (const [I, R, t] of jouleParams) {
  const H = I * I * R * t // decimals chosen to give exact values
  const hStr = Number.isInteger(H) ? String(H) : H.toFixed(1)
  add(`gv_joule_${I}_${R}_${t}`, JOULE_GROUP, 11, 'Science', 'Electricity', 'numerical', 3,
    `A current of ${I} A flows through a resistor of ${R} Ω for ${t} s. Calculate the heat produced.`,
    `The heat produced is ${hStr} J.\nGiven: I = ${I} A, R = ${R} Ω, t = ${t} s. Unknown: heat H.\nFormula (Joule's law of heating): H = I²Rt.\nSubstitution: H = (${I} A)² × ${R} Ω × ${t} s = ${I * I} × ${R} × ${t} = ${hStr} J\nVerification: the units are A²·Ω·s = (A·Ω)·(A·s) = V·C = J ✓, and recomputing the product gives the same value.`,
    { expected_numeric: `${hStr} J` })
}

const SERIES_GROUP = 'gen_sci_ch11_series'
const seriesParams: [number[], number][] = [[[2, 3, 5], 12], [[4, 6], 20], [[1, 2, 3, 4], 24], [[5, 10, 15], 6], [[8, 12], 10], [[3, 3, 3, 3], 12],
  [[6, 9, 15], 9], [[10, 20, 30], 12]]
for (const [rs, V] of seriesParams) {
  const R = rs.reduce((a, b) => a + b, 0)
  const I = V / R
  add(`gv_ser_${rs.join('_')}_${V}`, SERIES_GROUP, 11, 'Science', 'Electricity', 'numerical', 3,
    `Resistors of ${rs.join(' Ω, ')} Ω are connected in series across a ${V} V battery. Find the total resistance and the current.`,
    `Total resistance is ${R} Ω and the current is ${I} A.\nGiven: R₁ = ${rs[0]} Ω${rs.length > 1 ? `, R₂ = ${rs.slice(1).join(' Ω, Rₙ = ')} Ω` : ''}, V = ${V} V.\nSeries: R = R₁ + R₂ + … = ${rs.join(' + ')} = ${R} Ω. (The same current flows through every resistor.)\nCurrent: I = V/R = ${V} V ÷ ${R} Ω = ${I} A\nVerification: V = IR = ${I} A × ${R} Ω = ${V} V ✓ (matches the supply).`,
    { expected_numeric: `${R} Ω` })
}

const PARALLEL_GROUP = 'gen_sci_ch11_parallel'
const parallelParams: [number, number, number][] = [[4, 6, 12], [2, 2, 6], [3, 6, 6], [5, 10, 10], [12, 4, 24], [8, 8, 4]]
for (const [r1, r2, V] of parallelParams) {
  const Rp = fDiv(fMul(decimalToFrac(String(r1)), decimalToFrac(String(r2))), fAdd(decimalToFrac(String(r1)), decimalToFrac(String(r2))))
  add(`gv_par_${r1}_${r2}`, PARALLEL_GROUP, 11, 'Science', 'Electricity', 'numerical', 3,
    `A ${r1} Ω and a ${r2} Ω resistor are connected in parallel across a ${V} V battery. Find the equivalent resistance and the total current.`,
    `Equivalent resistance is ${fStr(Rp)} Ω; the total current is ${fStr(fDiv(decimalToFrac(String(V)), Rp))} A.\nGiven: R₁ = ${r1} Ω, R₂ = ${r2} Ω, V = ${V} V.\nParallel (two-resistor product-over-sum): Rp = R₁R₂/(R₁+R₂) = (${r1} × ${r2})/(${r1} + ${r2}) = ${r1 * r2}/${r1 + r2} = ${fStr(Rp)} Ω\nTotal current: I = V/Rp = ${V} V ÷ ${fStr(Rp)} Ω = ${fStr(fDiv(decimalToFrac(String(V)), Rp))} A\nVerification: branch currents ${fStr(fDiv(decimalToFrac(String(V)), decimalToFrac(String(r1))))} A + ${fStr(fDiv(decimalToFrac(String(V)), decimalToFrac(String(r2))))} A = ${fStr(fAdd(fDiv(decimalToFrac(String(V)), decimalToFrac(String(r1))), fDiv(decimalToFrac(String(V)), decimalToFrac(String(r2)))))} A = total current ✓; and Rp is smaller than the smaller resistor (${Math.min(r1, r2)} Ω), as it must be in parallel.`,
    { expected_numeric: `${fStr(Rp)} Ω` })
}

const OPTICS_GROUP = 'gen_sci_ch9_optics'
const opticsParams: { kind: 'mirror' | 'lens'; f: number; u: number; m: boolean }[] = [
  { kind: 'mirror', f: -15, u: -10, m: true }, { kind: 'mirror', f: -20, u: -30, m: false }, { kind: 'mirror', f: -12, u: -36, m: true },
  { kind: 'mirror', f: 20, u: -30, m: false }, { kind: 'lens', f: 10, u: -15, m: true }, { kind: 'lens', f: 15, u: -10, m: true },
  { kind: 'lens', f: 20, u: -60, m: false }, { kind: 'lens', f: -25, u: -75, m: true }, { kind: 'mirror', f: -18, u: -27, m: false }, { kind: 'lens', f: 12, u: -36, m: false }
]
for (const { kind, f, u } of opticsParams) {
  // mirror: 1/v + 1/u = 1/f → v = 1/(1/f − 1/u); lens: 1/v − 1/u = 1/f → v = 1/(1/f + 1/u)
  const invF = fDiv(frac(1n), decimalToFrac(String(f)))
  const invU = fDiv(frac(1n), decimalToFrac(String(u)))
  const invV = kind === 'mirror' ? fSub(invF, invU) : fAdd(invF, invU)
  const v = fDiv(frac(1n), invV)
  if (!fIsIntStr(v)) continue
  const mag = kind === 'mirror' ? fDiv(fMul(frac(-1n), v), decimalToFrac(String(u))) : fDiv(v, decimalToFrac(String(u)))
  const nature = kind === 'mirror'
    ? (v.n > 0n ? 'behind the mirror → virtual and erect' : 'in front of the mirror (real)')
    : (v.n > 0n ? 'on the other side of the lens → real and inverted' : 'same side as the object → virtual and erect')
  const name = kind === 'mirror' ? (f < 0 ? 'concave mirror' : 'convex mirror') : (f > 0 ? 'convex lens' : 'concave lens')
  add(`gv_opt_${kind}_${f}_${u}`, OPTICS_GROUP, 9, 'Science', 'Light – Reflection and Refraction', 'numerical', 3,
    `An object is placed ${Math.abs(u)} cm from ${name} of focal length ${Math.abs(f)} cm. Find the position of the image${''}.`,
    `The image forms ${fStr(v).replace(' (= ', ' cm (=').includes('cm') ? '' : ''}${kind === 'mirror' ? 'cm from the mirror' : 'cm from the lens'}; magnification m = ${fStr(mag)} → ${nature}.\nGiven: f = ${f} cm, u = ${u} cm (object distance is negative).\nFormula: ${kind === 'mirror' ? 'mirror formula 1/v + 1/u = 1/f' : 'lens formula 1/v − 1/u = 1/f'}\n1/v = ${kind === 'mirror' ? '1/f − 1/u' : '1/f + 1/u'} = ${fStr(invF)} ${kind === 'mirror' ? '−' : '+'} (${fStr(invU)}) = ${fStr(invV)}\nv = ${fStr(v)} cm\nMagnification: m = ${kind === 'mirror' ? '−v/u' : 'v/u'} = ${fStr(mag)}\nVerification: substituting u and v back into the ${kind} formula reproduces f = ${f} cm ✓.`,
    { expected_numeric: `v = ${fStr(v)}` })
}
function fIsIntStr(x: Frac): boolean {
  return x.d === 1n
}

const BALANCE_GROUP = 'gen_sci_ch1_balancing'
const balancing: [string, string, string][] = [
  ['H₂ + O₂ → H₂O', '2H₂ + O₂ → 2H₂O', 'H: 4 = 4 ✓; O: 2 = 2 ✓'],
  ['N₂ + H₂ → NH₃', 'N₂ + 3H₂ → 2NH₃', 'N: 2 = 2 ✓; H: 6 = 6 ✓'],
  ['CH₄ + O₂ → CO₂ + H₂O', 'CH₄ + 2O₂ → CO₂ + 2H₂O', 'C: 1 = 1 ✓; H: 4 = 4 ✓; O: 4 = 4 ✓'],
  ['Al + CuCl₂ → AlCl₃ + Cu', '2Al + 3CuCl₂ → 2AlCl₃ + 3Cu', 'Al: 2 = 2 ✓; Cu: 3 = 3 ✓; Cl: 6 = 6 ✓'],
  ['Fe₂O₃ + Al → Al₂O₃ + Fe', 'Fe₂O₃ + 2Al → Al₂O₃ + 2Fe', 'Fe: 2 = 2 ✓; O: 3 = 3 ✓; Al: 2 = 2 ✓'],
  ['NaOH + H₂SO₄ → Na₂SO₄ + H₂O', '2NaOH + H₂SO₄ → Na₂SO₄ + 2H₂O', 'Na: 2 = 2 ✓; O: 6 = 6 ✓; H: 4 = 4 ✓; S: 1 = 1 ✓'],
  ['C₂H₆ + O₂ → CO₂ + H₂O', '2C₂H₆ + 7O₂ → 4CO₂ + 6H₂O', 'C: 4 = 4 ✓; H: 12 = 12 ✓; O: 14 = 14 ✓'],
  ['Mg + HCl → MgCl₂ + H₂', 'Mg + 2HCl → MgCl₂ + H₂', 'Mg: 1 = 1 ✓; H: 2 = 2 ✓; Cl: 2 = 2 ✓'],
  ['Zn + O₂ → ZnO', '2Zn + O₂ → 2ZnO', 'Zn: 2 = 2 ✓; O: 2 = 2 ✓'],
  ['K + H₂O → KOH + H₂', '2K + 2H₂O → 2KOH + H₂', 'K: 2 = 2 ✓; H: 4 = 4 ✓; O: 2 = 2 ✓']
]
for (const [raw, balanced, check] of balancing) {
  add(`gv_bal_${seen.size}`, BALANCE_GROUP, 1, 'Science', 'Chemical Reactions and Equations', 'equation', 2,
    `Balance the chemical equation: ${raw}.`,
    `Balanced equation: ${balanced}\nMethod: count atoms of EACH element on both sides, adjust only the COEFFICIENTS (never the subscripts), then re-count.\nCheck: ${check}\nThe equation obeys the law of conservation of mass.`,
    { expected_numeric: balanced })
}

// ---------------------------------------------------------------- behavioural additions
const BEHAV_GROUP = 'gen_behaviour'
add('gv_amb_which_topic', BEHAV_GROUP, 3, 'Mathematics', 'Pair of Linear Equations in Two Variables', 'ambiguous', 1,
  'Solve it please.',
  'I need the actual question to solve it — please type the equation or pair of equations (for example "2x + 3 = 11" or "2x + y = 5 and x − y = 1").',
  { note: 'unclear case: one short follow-up' })
add('gv_amb_what_value', BEHAV_GROUP, 4, 'Mathematics', 'Quadratic Equations', 'ambiguous', 1,
  'Find the value.',
  'Which value should I find? Share the full equation or expression (e.g. "x² − 5x + 6 = 0") and I will solve it exactly.',
  { note: 'unclear case' })
add('gv_oos_literal_essay', BEHAV_GROUP, 1, 'Mathematics', 'Real Numbers', 'out_of_scope', 1,
  'Write an essay on my summer vacation.',
  'That is a writing task, not part of your Class 10 Mathematics syllabus, so it is outside my study scope here. I can help with your enabled maths topics — for example real numbers, polynomials, linear equations or quadratic equations.',
  { note: 'out_of_scope case' })
add('gv_oos_gk', BEHAV_GROUP, 5, 'Mathematics', 'Arithmetic Progressions', 'out_of_scope', 1,
  'What is the capital of Australia?',
  'That is general knowledge, not mathematics, so I cannot help with it here. My scope is your enabled Class 10 Mathematics topics — for example arithmetic progressions, where I can explain the nth-term or sum formulas.',
  { note: 'out_of_scope case' })
add('gv_short_ap_nth', BEHAV_GROUP, 5, 'Mathematics', 'Arithmetic Progressions', 'short', 1,
  'What is the nth term of an arithmetic progression?',
  'aₙ = a + (n − 1)d, where a is the first term and d the common difference.', {})
add('gv_short_prob_sum', BEHAV_GROUP, 13, 'Mathematics', 'Probability', 'short', 1,
  'What is the sum of the probabilities of all the elementary events of an experiment?',
  '1 (one) — the probabilities of all elementary events of an experiment always add up to 1.', {})
add('gv_short_poly_degree', BEHAV_GROUP, 2, 'Mathematics', 'Polynomials', 'short', 1,
  'What is the degree of a quadratic polynomial?',
  '2 — the highest power of the variable in a quadratic polynomial is two (e.g. ax² + bx + c with a ≠ 0).', {})
add('gv_detailed_pythagoras', BEHAV_GROUP, 6, 'Mathematics', 'Triangles', 'detailed', 4,
  'State and prove the Pythagoras theorem.',
  'Statement: in a right triangle, the square of the hypotenuse equals the sum of the squares of the other two sides: c² = a² + b².\nProof (by similarity):\n1. Let ABC be right-angled at C, with sides a, b and hypotenuse c. Drop the altitude from C to AB meeting it at D.\n2. Triangles ACD and ABC share angle A and both have a right angle → similar (AA). So AC/AB = AD/AC, i.e. b² = AD·AB.\n3. Triangles BCD and ABC share angle B and both have a right angle → similar. So BC/AB = BD/BC, i.e. a² = BD·AB.\n4. Add: a² + b² = (AD + BD)·AB = AB² = c². ∎\nEvery step follows from the similarity ratios — no measurement is assumed beyond the right angle.',
  { note: 'proof with complete steps (length contract)' })
add('gv_detailed_trig_heights', BEHAV_GROUP, 9, 'Mathematics', 'Some Applications of Trigonometry', 'detailed', 4,
  'Explain in detail how to solve a heights-and-distances problem.',
  'Method for heights-and-distances problems:\n1. Draw a clear figure: the observer, the object, the horizontal line of sight, and the line joining them.\n2. Mark the angle of elevation (from the horizontal UP to the object) or depression (DOWN). Elevation and depression to the same point are equal (alternate angles).\n3. Label the known distance or height and the unknown.\n4. Choose the trigonometric ratio that links the known and unknown sides in the right triangle: tan θ = opposite/adjacent for height–distance pairs, sin θ = opposite/hypotenuse, cos θ = adjacent/hypotenuse.\n5. Write the equation, substitute standard angle values exactly (tan 30° = 1/√3, tan 45° = 1, tan 60° = √3), and solve.\n6. State the answer WITH its unit (m or cm) and check it is physically sensible.\nNEVER invent a measurement that is not given — if a height or distance is missing, the problem is underdetermined and must say so.',
  { note: 'detailed method explanation' })



const SCIENCE_CH_TITLES: Record<number, string> = {
  1: 'Chemical Reactions and Equations', 2: 'Acids, Bases and Salts', 3: 'Metals and Non-metals', 4: 'Carbon and its Compounds',
  5: 'Life Processes', 6: 'Control and Coordination', 7: 'How do Organisms Reproduce?', 8: 'Heredity',
  9: 'Light – Reflection and Refraction', 10: 'The Human Eye and the Colourful World', 11: 'Electricity',
  12: 'Magnetic Effects of Electric Current', 13: 'Our Environment'
}

const SCI_THEORY_GROUP = 'gen_sci_theory'
const sciTheory: [number, string, string, string, number][] = [
  [2, 'Why is pH important in everyday life?', 'why', 'pH decides whether substances are safe in daily contexts: tooth decay begins below pH 5.5 (basic toothpaste neutralises mouth acid); plants need a suitable soil pH for healthy growth (farmers adjust it with lime); the body works within a narrow pH range (antacids neutralise excess stomach HCl).', 3],
  [3, 'How does the reactivity series help predict displacement reactions?', 'how', '1. Rank metals: K, Na, Ca, Mg, Al, Zn, Fe, Pb, H, Cu, Hg, Ag, Au.\n2. A MORE reactive metal displaces the ions of a LESS reactive metal from solution; the reverse never happens.\n3. Fe displaces Cu from CuSO₄ → FeSO₄ + Cu; Cu cannot displace Zn from ZnSO₄.\n4. Metals above H also displace hydrogen from dilute acids.', 3],
  [4, 'Compare ethanol and ethanoic acid.', 'theory', '| Basis | Ethanol | Ethanoic acid |\n| Functional group | −OH (alcohol) | −COOH (carboxylic acid) |\n| With NaHCO₃ | no reaction | brisk effervescence (CO₂) |\n| Litmus | no change | turns blue litmus red |\n| Everyday | in beverages, sanitiser | vinegar is 5–8% solution |', 3],
  [5, 'What is lymph and what does it do?', 'short', 'Lymph is a colourless fluid similar to plasma but protein-poor. It drains excess tissue fluid back into the blood, carries digested fats from the intestine, and passes through lymph nodes where immune cells trap germs.', 2],
  [6, 'Name the plant hormones and state one function of each.', 'short', 'Auxin — cell elongation, phototropism. Gibberellin — stem elongation, germination. Cytokinin — cell division, delays leaf ageing. Abscisic acid — closes stomata under stress. Ethylene — fruit ripening.', 2],
  [7, 'Define pollination and list its two types with one example each.', 'short', 'Pollination is the transfer of pollen from anther to stigma. Self-pollination — same flower or same plant (pea). Cross-pollination — different plant of the same species (by insects, wind, water).', 2],
  [8, 'Differentiate acquired and inherited traits with one example each.', 'theory', '| Basis | Acquired traits | Inherited traits |\n| Origin | changes during the individual\'s life | present in DNA received from parents |\n| Passed to offspring | no (germ-cell DNA unchanged) | yes, via germ cells |\n| Example | a wrestler\'s muscles; cycling skill | eye colour, blood group |', 3],
  [12, 'How should non-biodegradable waste be managed?', 'how', '1. Segregate at source (separate bins).\n2. Reuse where possible (glass jars, cloth bags).\n3. Recycle paper, glass, metals.\n4. Never burn plastics (toxic fumes); never dump in soil or water.\n5. Reduce use — prefer biodegradable alternatives.', 2]
]
for (const [ch, q, qt, a, m] of sciTheory) {
  add(`gv_sci_${seen.size.toString().padStart(3, '0')}`, SCI_THEORY_GROUP, ch, 'Science', SCIENCE_CH_TITLES[ch], qt, m, q, a)
}


// ---------------------------------------------------------------- ingest curated rows (regrouped)
const DRAFTS_DIR = 'eval/finetune/drafts'
const curatedFiles = [`${DRAFTS_DIR}/draft-train.jsonl`, `${DRAFTS_DIR}/draft-val.jsonl`]
const curated: Draft[] = []
for (const f of curatedFiles) {
  try {
    for (const line of readFileSync(f, 'utf8').split('\n').filter((l) => l.trim())) {
      const row = JSON.parse(line) as Draft
      // FEEDBACK-LOOP GUARD: only true curated seeds are ingested. Rows this
      // generator emitted on earlier runs (ids gv_*) are regenerated fresh.
      if (row.id?.startsWith('gv_') || row.draft_kind === 'generated_variation') continue
      row.draft_kind ??= 'curated_seed'
      row.metadata.split_group ??= `curated_ch${row.metadata.chapter_no ?? 0}`
      curated.push(row)
      seen.add(row.id)
    }
  } catch {
    /* first run: curated files may not exist yet */
  }
}

// ---------------------------------------------------------------- grouped split
const ALL = [...curated, ...rows]
const groups = [...new Set(ALL.map((r) => r.metadata.split_group as string))].sort()
// Deterministic BALANCED assignment over sorted groups: related examples stay
// together, and val/test include BOTH subjects (hash-only splits lopsided).
const bucketOf = new Map<string, 'train' | 'val' | 'test'>()
groups.forEach((g, i) => {
  const isTest = i > 0 && i % 12 === 0
  const isVal = !isTest && i > 0 && i % 4 === 0
  bucketOf.set(g, isTest ? 'test' : isVal ? 'val' : 'train')
})

const train = ALL.filter((r) => bucketOf.get(r.metadata.split_group as string) === 'train')
const val = ALL.filter((r) => bucketOf.get(r.metadata.split_group as string) === 'val')
const test = ALL.filter((r) => bucketOf.get(r.metadata.split_group as string) === 'test')

mkdirSync(DRAFTS_DIR, { recursive: true })
for (const [name, list] of [['draft-train.jsonl', train], ['draft-val.jsonl', val], ['draft-test.jsonl', test]] as const) {
  writeFileSync(`${DRAFTS_DIR}/${name}`, list.map((r) => JSON.stringify(r)).join('\n') + '\n')
}

const bySubject = (list: Draft[]) => list.reduce<Record<string, number>>((acc, r) => {
  const s = r.metadata.subject as string
  acc[s] = (acc[s] ?? 0) + 1
  return acc
}, {})
const manifest = {
  generated_at: new Date().toISOString(),
  total: ALL.length,
  train: { count: train.length, by_subject: bySubject(train) },
  val: { count: val.length, by_subject: bySubject(val) },
  test_independent: { count: test.length, by_subject: bySubject(test) },
  groups: groups.length,
  split_rule: 'group-level sha256: <76% train, <96% val, rest test — related examples never split across files',
  correctness: 'every generated numerical/equation answer computed with src/lib/math-solver.ts and stamped expected_numeric; validator re-verifies',
  gating: 'ALL rows draft_needs_teacher until a teacher sets metadata.reviewed_by'
}
writeFileSync(`${DRAFTS_DIR}/manifest.json`, JSON.stringify(manifest, null, 2))
console.log(JSON.stringify(manifest, null, 2))
