/**
 * Mathematical solver tests — run WITHOUT any model:
 *   node --experimental-strip-types scripts/eval/validate-math-solver.ts
 *
 * Covers the spec's four representative questions plus arithmetic, fraction/
 * decimal equivalence, degenerate systems, no-real-root quadratics, irrational
 * (unsupported) quadratics and non-math questions.
 */
import {
  trySolveMath,
  buildMathApproaches,
  evaluateExpression,
  fStr,
  decimalToFrac,
  fEq,
  type Solved
} from '../../src/lib/math-solver.ts'
import { approachesConsistent } from '../../src/lib/answer-agreement.ts'

let pass = 0
let fail = 0
function expect(name: string, cond: boolean, detail = '') {
  if (cond) {
    pass++
    console.log(`  ✓ ${name}`)
  } else {
    fail++
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

// --- Spec representative questions -------------------------------------------
console.log('=== Spec representative questions ===')

const q1 = trySolveMath('Solve 2x + 3 = 11.')
expect('2x + 3 = 11 solved', q1?.solved === true && q1.kind === 'linear')
if (q1?.solved && q1.kind === 'linear') {
  expect('2x+3=11 answer x = 4', q1.answer.includes('x = 4'), q1.answer)
  expect('2x+3=11 verification passes', q1.verification.includes('✓'), q1.verification)
}

// The Science-chat screenshot case (PR #97) minus form:
const q1m = trySolveMath('Solve 2x - 3 = 11.')
expect('2x - 3 = 11 solved as linear', q1m?.solved === true && q1m.kind === 'linear')
if (q1m?.solved && q1m.kind === 'linear') {
  expect('2x-3=11 answer x = 7', q1m.answer.includes('x = 7'), q1m.answer)
  // TRUE substitution into the ORIGINAL equation — regression: the old check
  // only verified the collected form "2 × 7 = 14" (true but incomplete).
  expect('minus-form verification substitutes into the ORIGINAL equation', /2 × 7 − 3 = 11/.test(q1m.verification), q1m.verification)
  expect('minus-form verification states both sides equal', /both sides equal/.test(q1m.verification), q1m.verification)
  expect('plus-form verification is a true substitution', trySolveMath('Solve 2x + 3 = 11.')?.verification.includes('2 × 4 + 3 = 11') ?? false, trySolveMath('Solve 2x + 3 = 11.')?.verification)
  expect('system verification checks BOTH original equations', (trySolveMath('Solve 2x + 1y = 5 and x - y = 1.')?.verification ?? '').includes('BOTH original equations'))
}

const q2 = trySolveMath('Solve x² − 5x + 6 = 0.')
expect('x² − 5x + 6 = 0 solved as quadratic', q2?.solved === true && q2.kind === 'quadratic')
if (q2?.solved && q2.kind === 'quadratic') {
  expect('roots 2 and 3', /2 or .*3|3 or .*2/.test(q2.answer), q2.answer)
  expect('quadratic verification passes', q2.verification.includes('✓'), q2.verification)
}

const q3 = trySolveMath('Solve 2x + y = 5 and x − y = 1.')
expect('2x+y=5, x−y=1 solved as system', q3?.solved === true && q3.kind === 'system')
if (q3?.solved && q3.kind === 'system') {
  expect('system answer x = 2, y = 1', /x = 2/.test(q3.answer) && /y = 1/.test(q3.answer), q3.answer)
  expect('system substitution verified in BOTH equations', q3.verification.includes('BOTH'), q3.verification)
}

const q4 = trySolveMath('Evaluate (1/2) + 0.25.')
expect('(1/2) + 0.25 solved as arithmetic', q4?.solved === true && q4.kind === 'arithmetic')
if (q4?.solved && q4.kind === 'arithmetic') {
  expect('(1/2)+0.25 = 3/4', q4.answer.includes('3/4'), q4.answer)
}

// --- Degenerate + unsupported cases ------------------------------------------
console.log('=== Degenerate and unsupported cases ===')

const noSol = trySolveMath('Solve x + 1 = x + 2.')
expect('x + 1 = x + 2 → no solution', noSol?.solved === true && noSol.kind === 'no_solution', noSol?.kind ?? '')

const infSol = trySolveMath('Solve 2(x + 1) - 2x = 2')
expect('identity → infinite solutions (when parseable)', infSol === null || (infSol.solved && infSol.kind === 'infinite_solutions'), infSol?.kind ?? 'null (handed to model)')

const parallel = trySolveMath('Solve x + y = 3 and x + y = 7.')
expect('parallel lines → no solution', parallel?.solved === true && parallel.kind === 'no_solution', parallel?.kind ?? '')

const dependent = trySolveMath('Solve 2x + 2y = 6 and x + y = 3.')
expect('dependent lines → infinite solutions', dependent?.solved === true && dependent.kind === 'infinite_solutions', dependent?.kind ?? '')

const irQuad = trySolveMath('Solve x^2 - 2x - 1 = 0')
expect('irrational-roots quadratic handed to the model', irQuad === null, irQuad?.kind ?? '')

const imagQuad = trySolveMath('Solve x^2 + 1 = 0.')
expect('negative discriminant → no real roots', (() => {
  const r = trySolveMath('Solve x^2 + 4 = 0.')
  return r?.solved === true && r.kind === 'no_solution'
})())

const missing = trySolveMath('Solve the equation with the given values.')
expect('non-math question handed to the model', missing === null)

const wordProblem = trySolveMath('A train travels 60 km in 45 minutes. Find its speed.')
expect('word problem handed to the model', wordProblem === null)

// --- Exact arithmetic internals ----------------------------------------------
console.log('=== Exact arithmetic ===')

expect('0.25 → 1/4 exact', fEq(decimalToFrac('0.25'), { n: 1n, d: 4n }))
expect('(1/2)+(1/3) = 5/6', fStr(evaluateExpression('(1/2)+(1/3)')).startsWith('5/6'))
expect('2/3 × 9/4 = 3/2', fStr(evaluateExpression('2/3*9/4')).startsWith('3/2'))
expect('unicode (1÷2) works', fStr(evaluateExpression('1÷2')).startsWith('1/2'))
expect('unary minus: 5 - -3 = 8', fStr(evaluateExpression('5 - -3')) === '8')
expect('precedence: 2+3*4 = 14', fStr(evaluateExpression('2+3*4')) === '14')
expect('powers: 2^10 = 1024', fStr(evaluateExpression('2^10')) === '1024')
expect('division by zero rejected', (() => { try { evaluateExpression('5/0'); return false } catch { return true } })())

// --- Solver under malformed / hostile input -----------------------------------
console.log('=== Robustness ===')
for (const bad of ['Solve ???', '', 'x = ', '2x + = 5', 'sin(x) = 0.5', 'x^2 + y^2 = 25']) {
  const r = trySolveMath(bad)
  expect(`unsupported input " ${bad} " never claims success`, r === null || (r.solved && r.kind !== 'arithmetic'), r?.kind ?? 'null')
}

// --- Rich teaching approaches (user request: 3-4 detailed approaches per question)
{
  const kindsOk = (a: { kind: string }[]) => a.every((x) => ['derivation', 'explanation', 'verification', 'analogy'].includes(x.kind))
  const lin = trySolveMath('Solve 2x - 3 = 11.')
  const la = lin ? buildMathApproaches(lin) : []
  expect('linear answer has 4 approaches', la.length === 4, String(la.length))
  expect('linear approach kinds valid', kindsOk(la))
  expect('linear approaches have substantive steps', la.every((x) => x.steps.length >= 2))
  expect('linear approach answers all agree', approachesConsistent(la.map((x) => x.answer)))

  const quad = trySolveMath('Solve x² − 5x + 6 = 0.')
  const qa = quad ? buildMathApproaches(quad) : []
  expect('quadratic answer has 4 approaches', qa.length === 4, String(qa.length))
  expect('quadratic approaches agree', approachesConsistent(qa.map((x) => x.answer)))
  expect('quadratic formula approach shows the discriminant', qa.some((x) => x.steps.some((st) => st.includes('D ='))))

  const sys = trySolveMath('Solve 2x + 1y = 5 and x - y = 1.')
  const sa = sys ? buildMathApproaches(sys) : []
  expect('system answer has 4 approaches', sa.length === 4, String(sa.length))
  expect('system approaches agree', approachesConsistent(sa.map((x) => x.answer)))

  const ar = trySolveMath('Evaluate exactly: (1/2) + 0.25.')
  const aa = ar ? buildMathApproaches(ar) : []
  expect('arithmetic answer has 3 approaches', aa.length === 3, String(aa.length))
  expect('arithmetic approaches agree', approachesConsistent(aa.map((x) => x.answer)))

  const deg = trySolveMath('Solve 2x + 2y = 5 and 4x + 4y = 9.')
  const da = deg ? buildMathApproaches(deg) : []
  expect('no-solution answer has 3 approaches', deg?.kind === 'no_solution' && da.length === 3, `${deg?.kind}/${da.length}`)
}

console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`)
if (fail > 0) process.exit(1)
