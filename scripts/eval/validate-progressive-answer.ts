#!/usr/bin/env node
/**
 * Progressive-answer validation — pure logic only (no DB, no model):
 *   1. single-flight dedup: concurrent identical asks share ONE generation
 *   2. appendApproachesMd: background approaches merge into the rendered
 *      message EXACTLY in the format the chat UI's parseApproachSections parses
 *   3. citation tail stays last; numbering continues; store-render parity
 *   4. prompt JSON: single_approach_contract exists, is NOT in the default
 *      _render_order (eval always renders the full four-approach contract)
 *
 * Run: node --experimental-strip-types scripts/eval/validate-progressive-answer.ts
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createFlightMap, singleFlight } from '../../src/lib/single-flight.ts'
import { answersAgree, approachesConsistent } from '../../src/lib/answer-agreement.ts'
import {
  appendApproachesMd,
  countApproachesInMd,
  renderApproachesMarkdown,
  type StoredApproach
} from '../../src/lib/answer-format.ts'

let passed = 0
let failed = 0
const results: { name: string; err?: string }[] = []

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn()
    passed++
    results.push({ name })
    console.log(`  ✓ ${name}`)
  } catch (err) {
    failed++
    results.push({ name, err: (err as Error).message })
    console.error(`  ✗ ${name}\n    ${(err as Error).message}`)
  }
}

const a1: StoredApproach = {
  label: 'Rearrange and solve',
  kind: 'derivation',
  steps: ['2x + 3 = 11', '2x = 8', 'x = 4'],
  answer: 'x = 4'
}
const a2: StoredApproach = {
  label: 'Transposition method',
  kind: 'explanation',
  steps: ['Move 3 across: 2x = 11 − 3', '2x = 8', 'x = 4'],
  answer: 'x = 4'
}
const a3: StoredApproach = {
  label: 'Substitution check',
  kind: 'verification',
  steps: ['Put x = 4 back: 2 × 4 + 3 = 8 + 3 = 11 ✓'],
  answer: 'x = 4'
}
const a4: StoredApproach = {
  label: 'Balance-scale picture',
  kind: 'analogy',
  steps: ['The equation is a balanced scale', 'Take 3 from both pans', 'Each pan holds 2x and 8 → x = 4'],
  answer: 'x = 4'
}

// UI parseApproachSections heading format — the merged markdown MUST match it
const UI_HEADING = /^\*\*Approach (\d+) — (.+?)\*\* \*\((.+?)\)\*\s*$/

await test('singleFlight: concurrent identical keys run fn ONCE and share the result', async () => {
  const flights = createFlightMap<string, number>()
  let runs = 0
  const call = () =>
    singleFlight(flights, 'k', async () => {
      runs++
      await new Promise((r) => setTimeout(r, 30))
      return 42
    })
  const out = await Promise.all([call(), call(), call(), call()])
  assert.equal(runs, 1, `expected 1 execution, got ${runs}`)
  assert.deepEqual(out, [42, 42, 42, 42])
})

await test('singleFlight: different keys run independently', async () => {
  const flights = createFlightMap<string, number>()
  const seen: string[] = []
  await Promise.all([
    singleFlight(flights, 'a', async () => void seen.push('a')),
    singleFlight(flights, 'b', async () => void seen.push('b'))
  ])
  assert.deepEqual(seen.sort(), ['a', 'b'])
})

await test('singleFlight: failure rejects ALL waiters and is NOT memoized', async () => {
  const flights = createFlightMap<string, number>()
  let runs = 0
  const call = () =>
    singleFlight(flights, 'k', async () => {
      runs++
      throw new Error('model down')
    })
  const res = await Promise.allSettled([call(), call()])
  assert.equal(res.every((r) => r.status === 'rejected'), true)
  assert.equal(runs, 1, 'failure must not trigger duplicate runs for concurrent callers')
  assert.equal(flights.size(), 0, 'failed flight must be removed')
  const second = await singleFlight(flights, 'k', async () => 'retry-ok')
  assert.equal(second, 'retry-ok', 'next caller after failure starts fresh')
})

await test('singleFlight: map cleans up after success', async () => {
  const flights = createFlightMap<string, number>()
  await singleFlight(flights, 'k', async () => 1)
  assert.equal(flights.size(), 0)
})

await test('appendApproachesMd: merged output matches the chat UI heading format for ALL approaches', () => {
  const base = renderApproachesMarkdown('The solution is x = 4.', [a1], ['NCERT Electricity, p. 12'])
  const merged = appendApproachesMd(base, [a2, a3, a4], 1, 'The solution is x = 4.')
  const lines = merged.split('\n')
  const headings = lines.filter((l) => UI_HEADING.test(l))
  assert.equal(headings.length, 4, `expected 4 UI-parseable headings, got ${headings.length}: ${JSON.stringify(headings)}`)
  const nums = headings.map((h) => Number(UI_HEADING.exec(h)![1]))
  assert.deepEqual(nums, [1, 2, 3, 4], 'numbering must continue 1..4')
})

await test('appendApproachesMd: citation tail stays LAST after merged approaches', () => {
  const base = renderApproachesMarkdown('The solution is x = 4.', [a1], ['NCERT Electricity, p. 12'])
  const merged = appendApproachesMd(base, [a2, a3, a4], 1, 'The solution is x = 4.')
  const tailIdx = merged.indexOf('\n---\n')
  assert.ok(tailIdx > 0, 'citation separator missing')
  const tail = merged.slice(tailIdx)
  assert.match(tail, /\[1\] NCERT Electricity, p\. 12/)
  assert.equal(/\*\*Approach \d+/.test(tail), false, 'no approach block may appear after the citation footer')
  assert.match(merged.slice(0, tailIdx), /\*\*Approach 4/, 'approach 4 must render BEFORE the citation footer')
})

await test('appendApproachesMd: works without a citation tail (store-rendered answers)', () => {
  const base = renderApproachesMarkdown('summary', [a1], [])
  const merged = appendApproachesMd(base, [a2], 1, 'summary')
  assert.equal(countApproachesInMd(merged), 2)
  assert.match(merged, /\*\*Answer:\*\* x = 4/)
})

await test('appendApproachesMd: skips Answer line only when identical to summary; handles empty list', () => {
  const base = renderApproachesMarkdown('The solution is x = 4.', [a1], [])
  const same = { label: 'Another route', kind: 'explanation' as const, steps: ['s'], answer: 'The solution is x = 4.' }
  const merged = appendApproachesMd(base, [same, a3], 1, 'The solution is x = 4.')
  // base contributes 1 Answer line (a1), `same` must be skipped (answer === summary), a3 contributes 1
  assert.equal((merged.match(/\*\*Answer:\*\*/g) ?? []).length, 2, 'answer identical to summary must not repeat')
  assert.equal(appendApproachesMd(base, [], 1), base, 'empty list returns content unchanged')
})

await test('countApproachesInMd: tracks the HIGHEST approach number', () => {
  assert.equal(countApproachesInMd(renderApproachesMarkdown('s', [a1], [])), 1)
  const merged = appendApproachesMd(renderApproachesMarkdown('s', [a1], []), [a2, a3, a4], 1, 's')
  assert.equal(countApproachesInMd(merged), 4)
})

await test('renderApproachesMarkdown: store-render parity (summary bold first, numbered steps)', () => {
  const md = renderApproachesMarkdown('The solution is x = 4.', [a1], [])
  assert.ok(md.startsWith('**The solution is x = 4.**'))
  assert.match(md, /1\. 2x \+ 3 = 11/)
})

await test('prompt JSON: single_approach_contract exists, NOT in default render order, version bumped', () => {
  const p = JSON.parse(readFileSync(new URL('../../scripts/tutor-prompt.json', import.meta.url), 'utf8')) as {
    version: string
    prompt: Record<string, unknown>
    _render_order: string[]
  }
  assert.ok(Array.isArray(p.prompt.single_approach_contract), 'single_approach_contract block missing')
  assert.ok(!p._render_order.includes('single_approach_contract'), 'eval must keep rendering the FULL contract by default')
  assert.ok(p._render_order.includes('four_approach_contract'), 'four_approach_contract must stay in the eval render order')
  assert.match(p.version, /v6$/, 'prompt version should be bumped to v6')
})

await test('answer-agreement: same-result phrasings agree (containment, overlap, fraction=decimal)', () => {
  assert.equal(answersAgree('I = 2 A', '2 A'), true)
  assert.equal(answersAgree('2 A', 'The current is 2 amperes'), true)
  assert.equal(answersAgree('3/4', '0.75'), true)
  assert.equal(answersAgree('x = 4', 'so x equals 4'), true)
})

await test('answer-agreement: contradictions are detected (value, unit, none)', () => {
  assert.equal(answersAgree('2 A', '3 A'), false, 'different values must disagree')
  assert.equal(answersAgree('2 A', '2 V'), false, 'same value wrong unit must disagree')
  assert.equal(answersAgree('x = 7', 'x = 4'), false, 'the screenshot contradiction must be caught')
})

await test('answer-agreement: approachesConsistent covers summary vs approaches', () => {
  assert.equal(approachesConsistent(['x = 7', 'x = 7', 'The value of x is 7.']), true)
  // the screenshot shape: summary/answer say 4 while the worked approach says 7
  assert.equal(approachesConsistent(['The value of x is 4.', '4', 'x = 7']), false)
  assert.equal(approachesConsistent(['only one']), true)
})

console.log(`\n=== Result: ${passed} passed, ${failed} failed ===`)
if (failed > 0) process.exit(1)
