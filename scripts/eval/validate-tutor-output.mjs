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
import { readFileSync } from 'node:fs'
import { formatCheck, citationCheck, competitiveCheck, coverage, retrievalHit } from './lib.mjs'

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

// --- consistency: phrasings of the SAME result must NOT be flagged (the g01/g03 false positive)
const SAME_RESULT = JSON.parse(JSON.stringify(GOOD_NUMERICAL))
SAME_RESULT.approaches[0].answer = 'I = 2 A'
SAME_RESULT.approaches[1].answer = '2 A'                      // containment
SAME_RESULT.approaches[2].answer = 'The current is 2 amperes' // stemmed word overlap
SAME_RESULT.approaches[3].answer = '2'                        // numerically equal, units absent vs present → containment? no — numeric equal + unit subset rule
const sr = formatCheck(SAME_RESULT)
expect('same-result phrasings agree (containment/overlap)', sr.ok, sr.problems?.join('; '))

const FRACTION_DECIMAL = JSON.parse(JSON.stringify(GOOD_NUMERICAL))
FRACTION_DECIMAL.approaches[0].answer = '3/4'
FRACTION_DECIMAL.approaches[1].answer = '0.75'
FRACTION_DECIMAL.approaches[2].answer = 'the result is 3 ÷ 4 = 0.75'
FRACTION_DECIMAL.approaches[3].answer = '0.75'
const fd = formatCheck(FRACTION_DECIMAL)
expect('fraction ≡ decimal answers agree numerically', fd.ok, fd.problems?.join('; '))

const UNIT_CONTRADICTION = JSON.parse(JSON.stringify(GOOD_NUMERICAL))
UNIT_CONTRADICTION.approaches[1].answer = '2 V'
expect('same value but wrong unit still flagged', formatCheck(UNIT_CONTRADICTION).ok === false)

// --- coverage word-form tolerance (stemmer)
const stemCov = coverage(
  { expected_points: [['heat glows because the element is a high resistance alloy']] },
  'the element glows red hot while the copper cord stays cold because the alloy has high resistance'
)
expect('stemmed word-forms count toward coverage (glows/glow, resistance)', (stemCov?.score ?? 0) === 1, `score=${stemCov?.score}`)

// --- retrieval hit: chapter match via chapter_id, not doc-title luck
const p1 = { source_title: 'NCERT Class 10 Science Textbook', chapter_id: 'chE', content: 'parallel combination 4 ohm 6 ohm equivalent resistance' }
const p2 = { source_title: 'Electricity chapter notes', chapter_id: 'chL', content: 'life processes nutrition' }
const titles = new Map([['chE', 'Electricity'], ['chL', 'Life Processes']])
const hitCh = retrievalHit({ retrieval: { expect_chapter_title: 'Electricity' } }, [p1, p2], titles)
expect('chapter hit via chapter_id → chapters.title', hitCh.hit === true && hitCh.first_hit_rank === 1, JSON.stringify(hitCh))
const artifact = retrievalHit({ retrieval: { expect_chapter_title: 'Electricity' } }, [p2], titles)
expect('doc-title luck no longer counts when real chapter differs (g08 artifact)', artifact.hit === false, JSON.stringify(artifact))
const noMap = retrievalHit({ retrieval: { expect_chapter_title: 'Electricity' } }, [{ source_title: 'Electricity p12', content: 'x' }])
expect('source_title fallback preserved when no chapter map', noMap.hit === true)

// --- golden-variant hygiene: no combined 'A or B' phrases (a variant must be
// ONE accepted phrasing — '3:1 or 1:2:1' could never match an answer saying
// just '3:1', which under-scored g10 at 20%)
for (const file of ['eval/golden-set.jsonl', 'eval/golden-math.jsonl']) {
  const rows = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.trim() && !l.trim().startsWith('#'))
    .map((l) => JSON.parse(l))
  const bad = []
  for (const r of rows) {
    for (const alts of r.expected_points ?? []) {
      for (const v of alts) if (/\bor\b/i.test(v)) bad.push(`${r.id}: ${v}`)
    }
  }
  expect(`no combined 'A or B' variants in ${file}`, bad.length === 0, bad.join('; '))
}
{
  const g10 = readFileSync(new URL('../../eval/golden-set.jsonl', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.trim() && !l.trim().startsWith('#'))
    .map((l) => JSON.parse(l))
    .find((r) => r.id === 'g10_recessive_f2')
  const all = (g10?.expected_points ?? []).flat()
  expect('g10: split ratio variants present (3:1 AND 1:2:1)', all.includes('3:1') && all.includes('1:2:1'))
  expect('g10: Tt/tt genotype variants present', all.includes('Tt') && all.includes('tt'))
}

console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`)
process.exit(fail === 0 ? 0 : 1)
