/**
 * Numerical grading tests — correct AND incorrect numerical answers, units,
 * signs, fraction/decimal equivalence, keyword fallback:
 *   node --experimental-strip-types scripts/eval/validate-numeric-grading.ts
 */
import { gradeShortAnswer, parseNumericAnswer, compareNumeric } from '../../src/lib/quiz-grading.ts'

let pass = 0
let fail = 0
function expect(name: string, cond: boolean, detail = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`) }
}

console.log('=== Numeric grading: correct answers ===')
expect('2 A accepted for "2 A"', gradeShortAnswer('The current is 2 A', '2 A'))
expect('2A without space accepted', gradeShortAnswer('The current is 2 A', '2A'))
expect('"2 ampere" accepted for "2 A" (unit alias)', gradeShortAnswer('The current is 2 A', '2 ampere'))
expect('"I = 2 A" accepted', gradeShortAnswer('The current is 2 A', 'I = 2 A'))
expect('fraction 1/2 accepted for 0.5', gradeShortAnswer('0.5', '1/2'))
expect('decimal 0.5 accepted for 1/2', gradeShortAnswer('1/2', '0.50'))
expect('equivalent fraction 2/4 accepted for 1/2', gradeShortAnswer('1/2', '2/4'))
expect('negative sign correct: -2 accepted for -2', gradeShortAnswer('-2 A', '-2 A'))
expect('rounded within 0.5% accepted (2.4 → 2.4)', gradeShortAnswer('2.4 Ω', '2.4 Ω'))
expect('value with explanation text accepted', gradeShortAnswer('The equivalent resistance is 2.4 Ω', 'Req = 2.4 Ω because parallel'))
expect('physics numeric with formula noise', gradeShortAnswer('I = V/R = 12 V ÷ 6 Ω = 2 A', '2 A'))
expect('50 Ω accepted', gradeShortAnswer('R = 50 Ω', '50 Ω'))
expect('ohm alias accepted', gradeShortAnswer('R = 50 Ω', '50 ohms'))

console.log('=== Numeric grading: incorrect answers ===')
expect('wrong value rejected', !gradeShortAnswer('The current is 2 A', '3 A'))
expect('wrong SIGN rejected (2 vs -2)', !gradeShortAnswer('The current is -2 A', '2 A'))
expect('wrong SIGN rejected (-2 vs 2)', !gradeShortAnswer('The current is 2 A', '-2 A'))
expect('wrong unit rejected (2 V vs 2 A)', !gradeShortAnswer('The current is 2 A', '2 V'))
expect('missing unit rejected when expected has one', !gradeShortAnswer('The current is 2 A', '2'))
expect('bare number vs ohm rejected', !gradeShortAnswer('R = 50 Ω', '50'))
expect('order-of-magnitude error rejected', !gradeShortAnswer('0.5', '5'))
expect('student numeric wrong never falls back to keywords', !gradeShortAnswer('The current is 2 A drawn from the battery', 'The current is 3 A drawn from the battery'))

console.log('=== Keyword fallback (non-numerical) ===')
expect('definition answer still graded by keywords', gradeShortAnswer('Autotrophic nutrition is the mode of nutrition in which organisms prepare their own food from simple inorganic substances', 'organisms make their own food from simple substances'))
expect('empty student answer fails', !gradeShortAnswer('2 A', ''))
expect('completely unrelated fails', !gradeShortAnswer('The current is 2 A', 'photosynthesis occurs in leaves'))

console.log('=== Parser details ===')
const p1 = parseNumericAnswer('-2.5 Ω')
expect('signed decimal + unit parsed', p1?.value === -2.5 && p1?.unit === 'Ω', JSON.stringify(p1))
const p2 = parseNumericAnswer('3/4')
expect('fraction parsed as 0.75', p2?.value === 0.75)
const cmp = compareNumeric('1/2', '0.5')
expect('compareNumeric 1/2 vs 0.5 true', cmp === true)
const cmp2 = compareNumeric('2 A', '2')
expect('compareNumeric missing unit → false', cmp2 === false)
const cmp3 = compareNumeric('photosynthesis', 'respiration')
expect('no numbers on either side → null (keyword path)', cmp3 === null)

console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`)
if (fail > 0) process.exit(1)
