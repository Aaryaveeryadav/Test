#!/usr/bin/env node
/**
 * Model comparison — runs the SAME golden set against TWO OR MORE local Ollama
 * models with IDENTICAL settings (temperature 0.4, num_ctx 8192, same prompts,
 * same retrieval), then reports correctness/citation/format/competitive/
 * reliability per model plus measured residency (weights in VRAM) and latency.
 *
 * DECISION RULE (recorded in the report; production is NOT changed by this
 * script): a candidate may replace the production chat model only when, over
 * the same golden set, it
 *   1. matches or beats the current model's mean expected-point coverage,
 *   2. does not regress citation validity or format compliance,
 *   3. does not regress JSON parse reliability,
 *   4. fits its weights fully in the measured free VRAM of the GPU box
 *      (size_vram from Ollama /api/ps), and
 *   5. keeps latency within the tolerance the school finds acceptable.
 * Until a candidate satisfies ALL of these on the approved golden set, the
 * production model stays as configured via OLLAMA_CHAT_MODEL.
 *
 * Memory context: this deployment targets a single RTX 3050-class GPU (~4 GB
 * VRAM). An 8B Q4_K_M model is ≈4.7–4.9 GB of weights alone — it CANNOT sit
 * fully in 4 GB VRAM and will layer-offload to CPU (slower, but still works).
 * The script MEASURES this via /api/ps instead of assuming it.
 *
 * Usage (on the machine that reaches Ollama + Supabase):
 *   node --env-file=.env.local scripts/eval/compare-models.mjs \
 *        --models "llama3.1:8b,qwen2.5:3b" [--golden eval/golden-set.jsonl] [--limit N]
 *
 * Results: eval/results/comparison-<timestamp>.{json,md}
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  requireEnv, loadGoldenSet, resolveScope, retrieve, buildEvalSystemPrompt, buildEvalUserPrompt,
  chatJson, modelStats, coverage, formatCheck, citationCheck, competitiveCheck, retrievalHit,
  percentile, flag
} from './lib.mjs'

const models = (flag('models') ?? '').split(',').map((m) => m.trim()).filter(Boolean)
if (models.length < 2) {
  console.error('Give at least two models, e.g. --models "llama3.1:8b,qwen2.5:3b"')
  process.exit(1)
}
const goldenPath = flag('golden', 'eval/golden-set.jsonl')
const limit = Number(flag('limit', Infinity))
const entries = loadGoldenSet(goldenPath).slice(0, Number.isFinite(limit) ? limit : undefined)

const admin = requireEnv()
console.log(`Comparing: ${models.join(' vs ')} · ${entries.length} golden entries`)

// Retrieve ONCE per question — the comparison must differ only by chat model.
const scopes = new Map()
for (const entry of entries) {
  const scope = await resolveScope(admin, entry)
  if (!scope) {
    console.log(`- ${entry.id}: SKIP (scope not in DB)`)
    scopes.set(entry.id, null)
    continue
  }
  const { passages, semantic } = await retrieve(admin, { query: entry.question, subjectId: scope.subjectId, chapterId: scope.chapterId })
  scopes.set(entry.id, { scope, passages, semantic })
  console.log(`- ${entry.id}: ${passages.length} passages (semantic: ${semantic ? 'yes' : 'no'})`)
}

const perModel = {}
for (const model of models) {
  console.log(`\n=== ${model} ===`)
  const rows = []
  for (const entry of entries) {
    const ctx = scopes.get(entry.id)
    if (!ctx) continue
    const { scope, passages } = ctx
    const system = buildEvalSystemPrompt({
      boardName: scope.boardName,
      grade: scope.grade,
      subjectName: scope.subjectName,
      chapterTitle: entry.chapter_title ?? null
    })
    const res = await chatJson(model, system, buildEvalUserPrompt(passages, entry.question))
    const row = { id: entry.id, latency_ms: res.latencyMs, answer_case_match: null }
    if (!res.ok || !res.parsed) {
      row.failed = res.error ?? res.parseError ?? 'unparseable'
      rows.push(row)
      console.log(`  - ${entry.id}: FAIL (${row.failed})`)
      continue
    }
    const parsed = res.parsed
    const answerText =
      [parsed.summary, ...(parsed.approaches ?? []).flatMap((a) => [a?.label, ...(a?.steps ?? []), a?.answer])]
        .map(String)
        .join(' ') || ''
    row.answer_case = String(parsed.answer_case ?? '')
    row.answer_case_match = entry.expected_answer_case == null ? null : row.answer_case === entry.expected_answer_case
    row.coverage = coverage(entry, answerText)
    row.format = formatCheck(parsed)
    row.citations = citationCheck(parsed, passages)
    row.competitive = competitiveCheck(parsed, entry)
    rows.push(row)
    const cov = row.coverage ? `${Math.round(row.coverage.score * 100)}%` : 'n/a'
    console.log(`  - ${entry.id}: cov=${cov} cites ${row.citations.valid}/${row.citations.cites} fmt=${row.format.ok ? 'ok' : 'problems'} ${row.latency_ms}ms`)
  }

  const latencies = rows.filter((r) => r.latency_ms && !r.failed).map((r) => r.latency_ms)
  // Capture residency right after the run so weights are still loaded.
  const stats = await modelStats()
  const mine = stats?.find((s) => s.name.includes(model.split(':')[0]) && s.name.includes(model.split(':')[1] ?? ''))
  perModel[model] = {
    rows,
    parse_failures: rows.filter((r) => r.failed).length,
    mean_point_coverage: mean(rows.map((r) => r.coverage?.score).filter((v) => v != null)),
    answer_case_accuracy: pct(rows.filter((r) => r.answer_case_match === true).length, rows.filter((r) => r.answer_case_match != null).length),
    format_compliance: pct(rows.filter((r) => r.format?.ok).length, rows.filter((r) => r.format).length),
    citation_valid_answers: rows.filter((r) => r.citations && r.citations.cites > 0 && r.citations.invalid === 0 && r.citations.inline_invalid.length === 0).length,
    invalid_citation_answers: rows.filter((r) => r.citations && (r.citations.invalid > 0 || r.citations.inline_invalid.length > 0)).length,
    competitive_ok: rows.filter((r) => r.competitive?.applicable && r.competitive.ok).length,
    competitive_applicable: rows.filter((r) => r.competitive?.applicable).length,
    latency_ms: { p50: percentile(latencies, 50), p95: percentile(latencies, 95) },
    residency: mine ?? null
  }
}

function pct(a, b) { return b > 0 ? a / b : null }
function mean(arr) { return arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : null }
function fmtP(v) { return v == null ? '—' : `${Math.round(v * 100)}%` }

const report = {
  ran_at: new Date().toISOString(),
  golden_file: goldenPath,
  entries: entries.length,
  settings: { temperature: 0.4, num_ctx: 8192, format: 'json', match_count: 6, rrf_k: 60 },
  models: perModel,
  decision_rule: [
    'candidate ≥ current mean expected-point coverage',
    'no regression in citation validity or format compliance',
    'no regression in JSON parse reliability',
    'weights fit fully in measured free VRAM (size_vram)',
    'latency within school-accepted tolerance',
    'ALL five must hold on the approved golden set before production changes'
  ],
  production_model: process.env.OLLAMA_CHAT_MODEL || 'llama3.1:8b (code default) — unchanged by this script'
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const outJson = `eval/results/comparison-${stamp}.json`
const outMd = outJson.replace('.json', '.md')
mkdirSync(dirname(outJson), { recursive: true })
writeFileSync(outJson, JSON.stringify(report, null, 2))

const md = [
  `# Model comparison — ${report.ran_at}`,
  ``,
  `Golden set: \`${goldenPath}\` (${entries.length} entries) · identical settings: temperature 0.4, num_ctx 8192, JSON mode, same retrieval`,
  ``,
  `| Metric | ${models.join(' | ')} |`,
  `|---|${models.map(() => '---|').join('')}`,
  `| Answer-case accuracy | ${models.map((m) => fmtP(perModel[m].answer_case_accuracy)).join(' | ')} |`,
  `| Mean expected-point coverage | ${models.map((m) => fmtP(perModel[m].mean_point_coverage)).join(' | ')} |`,
  `| Format compliance | ${models.map((m) => fmtP(perModel[m].format_compliance)).join(' | ')} |`,
  `| Valid-citation answers | ${models.map((m) => `${perModel[m].citation_valid_answers}/${perModel[m].rows.length}`).join(' | ')} |`,
  `| Invalid-citation answers | ${models.map((m) => String(perModel[m].invalid_citation_answers)).join(' | ')} |`,
  `| Competitive labelling ok | ${models.map((m) => `${perModel[m].competitive_ok}/${perModel[m].competitive_applicable}`).join(' | ')} |`,
  `| Parse failures | ${models.map((m) => String(perModel[m].parse_failures)).join(' | ')} |`,
  `| Latency p50 / p95 (ms) | ${models.map((m) => `${perModel[m].latency_ms.p50 ?? '—'} / ${perModel[m].latency_ms.p95 ?? '—'}`).join(' | ')} |`,
  `| Weights size (GB) | ${models.map((m) => (perModel[m].residency ? (perModel[m].residency.size_bytes / 1e9).toFixed(2) : 'not measured')).join(' | ')} |`,
  `| In VRAM (GB) | ${models.map((m) => (perModel[m].residency ? (perModel[m].residency.size_vram_bytes != null ? (perModel[m].residency.size_vram_bytes / 1e9).toFixed(2) : 'n/a') : 'not measured')).join(' | ')} |`,
  ``,
  `## Decision rule`,
  ...report.decision_rule.map((r) => `- ${r}`),
  ``,
  `Production model (\`${report.production_model}\`) was NOT changed by this script.`
].join('\n')
writeFileSync(outMd, md)
console.log(`\nWrote ${outJson} and ${outMd}`)
console.log(JSON.stringify(Object.fromEntries(models.map((m) => [m, {
  coverage: perModel[m].mean_point_coverage,
  format: perModel[m].format_compliance,
  invalid_citations: perModel[m].invalid_citation_answers,
  parse_failures: perModel[m].parse_failures,
  p50_ms: perModel[m].latency_ms.p50,
  vram_gb: perModel[m].residency ? +( (perModel[m].residency.size_vram_bytes ?? 0) / 1e9 ).toFixed(2) : null
}])), null, 2))
