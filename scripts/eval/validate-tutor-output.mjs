#!/usr/bin/env node
/**
 * Tutor response FORMATTING tests — validates the four-approach output
 * contract offline, using the SAME deterministic metrics as the live eval
 * (scripts/eval/lib.mjs). No Ollama / Supabase needed.
 *
 * Fixtures cover: a correct answer-first numerical with units, LaTeX leaks,
 * disagreeing approach answers, missing [Competitive] labels, invalid
 * citation ids, and count/empty-step failures.
 */
import { formatCheck, citationCheck, competitiveCheck, coverage } from './lib.mjs'

let pass = 0
let fail = 0
function expect(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`) }
}

const passages = [{ content: 'Ohm’s law…' }, { content: 'Resistivity…' }, { content: 'Circuit…' }]

const GOOD_NUMERICAL = {
  answer_case: 'covered',
  label: 'Ohm’s law calculation',
  summary: 'The current is 2 A.',
  approaches: [
    { label: 'Ohm’s law', kind: 'derivation', steps: ['I = V/R = 12 V ÷ 6 Ω', '= 2 A'], answer: 'I = 2 A' },
    { label: 'From the definition of resistance', kind: 'explanation', steps: ['6 Ω means 6 V drives 1 A', '12 V drives twice: 2 A'], answer: 'I = 2 A' },
    { label: 'Substitution check', kind: 'verification', steps: ['R = V/I = 12 V ÷ 2 A = 6 Ω ✓'], answer: 'I = 2 A' },
    { label: 'Water pipe analogy', kind: 'analogy', steps: ['Higher pressure (voltage) through the same narrow pipe (resistance) doubles the flow'], answer: 'I = 2 A' }
  ],
  citations: ['S1'],
  concept: 'Ohm’s law',
  diagram: null,
  needs_followup: null
}

const LATEX_LEAK = JSON.parse(JSON.stringify(GOOD_NUMERICAL))
LATEX_LEAK.approaches[0].steps[0] = 'I = \\frac{V}{R} = \\frac{12}{6}'

const DISAGREEING = JSON.parse(JSON.stringify(GOOD_NUMERICAL))
DISAGREEING.approaches[1].answer = 'I = 3 A'

const MISSING_UNITS = JSON.parse(JSON.stringify(GOOD_NUMERICAL))
MISSING_UNITS.summary = 'The current is 2.'
MISSING_UNITS.approaches.forEach((a) => {
  a.steps = a.steps.map((s) => s.replace(/2 A/g, '2').replace(/12 V ÷ 6 Ω/g, '12 ÷ 6'))
  a.answer = a.answer.replace(/I = 2 A/g, 'I = 2')
})

const UNLABELLED_COMPETITIVE = {
  answer_case: 'application',
  label: 'bridge shortcut',
  summary: 'Use the balanced-bridge shortcut.',
  approaches: [
    { label: 'Wheatstone shortcut', kind: 'derivation', steps: ['remove the middle resistor'], answer: '3.33 Ω' },
    { label: 'Series-parallel', kind: 'derivation', steps: ['(2+3) parallel (4+6)'], answer: '3.33 Ω' },
    { label: 'Node analysis', kind: 'verification', steps: ['current through middle is zero'], answer: '3.33 Ω' },
    { label: 'Intuition', kind: 'analogy', steps: ['equal potential — no flow'], answer: '3.33 Ω' }
  ],
  citations: [],
  concept: 'Equivalent resistance',
  diagram: null,
  needs_followup: null
}

const BAD_CITATION = JSON.parse(JSON.stringify(GOOD_NUMERICAL))
BAD_CITATION.approaches[0].steps[0] = 'Per [S9], I = V/R'
BAD_CITATION.citations = ['S9']

const TOO_FEW = JSON.parse(JSON.stringify(GOOD_NUMERICAL))
TOO_FEW.approaches = TOO_FEW.approaches.slice(0, 2)

console.log('=== Tutor output formatting tests ===')
const g = formatCheck(GOOD_NUMERICAL)
expect('good numerical passes formatCheck', g.ok, g.problems?.join('; '))
expect('summary is answer-first (starts with the result)', GOOD_NUMERICAL.summary.startsWith('The current is 2 A'))
expect('numerical steps carry units', /2 A/.test(GOOD_NUMERICAL.approaches[0].steps[1]))
expect('verification approach substitutes back', /R = V\/I/.test(GOOD_NUMERICAL.approaches[2].steps[0]))
const gc = coverage(
  { expected_points: [['I = V/R'], ['12 ÷ 6', '12 V ÷ 6'], ['2 A', 'I = 2'], ['ampere', 'A']] },
  [GOOD_NUMERICAL.summary, ...GOOD_NUMERICAL.approaches.flatMap((a) => [a.label, ...a.steps, a.answer])].join(' ')
)
expect('golden expected-points fully covered', gc?.score === 1, `score=${gc?.score}`)

expect('LaTeX leak detected', formatCheck(LATEX_LEAK).ok === false)
expect('disagreeing answers detected', formatCheck(DISAGREEING).ok === false)
expect('too few approaches detected', formatCheck(TOO_FEW).ok === false)

const cit = citationCheck(BAD_CITATION, passages)
expect('citation [S9] (not provided) flagged invalid', cit.invalid === 1 && cit.inline_invalid.includes('S9'))
const citGood = citationCheck(GOOD_NUMERICAL, passages)
expect('valid citation accepted', citGood.valid === 1 && citGood.invalid === 0 && citGood.inline_invalid.length === 0)

const comp = competitiveCheck(UNLABELLED_COMPETITIVE, { competitive_only: true })
expect('unlabelled competitive method fails competitiveCheck', comp.applicable && !comp.ok)

// unit-discipline fixture (MISSING_UNITS) — coverage proxy: golden point "2 A" absent
const mu = coverage({ expected_points: [['2 A']] }, JSON.stringify(MISSING_UNITS.approaches))
expect('bare numbers (no unit) score lower on unit-bearing point', (mu?.score ?? 1) < 1)

console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`)
process.exit(fail === 0 ? 0 : 1)
