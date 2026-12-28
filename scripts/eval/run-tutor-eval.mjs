#!/usr/bin/env node
/**
 * Tutor evaluation runner — measures the live RAG pipeline against the golden
 * set (eval/golden-set.jsonl).
 *
 * WHAT IT MEASURES (per docs/rag-quality.md):
 *   retrieval    — did approved material for the right chapter/page surface in
 *                  the fused top-k (hit rank, semantic availability)?
 *   correctness  — share of teacher-approved expected points covered by the
 *                  answer (deterministic lexical match; optional --judge uses a
 *                  model as a second rater — it is a rater, never ground truth)
 *   citation     — every cited [S#] must be a passage actually provided; a
 *                  "covered" verdict with zero valid citations is a failure
 *   format       — the four-approach output contract (kinds, steps, no LaTeX,
 *                  consistent final answers)
 *   competitive  — "[Competitive]" labelling on competitive-only questions
 *   reliability  — JSON parse success, error rate, latency p50/p95
 *
 * SCOPE GUARDS:
 *   - entries with status "draft_needs_teacher" are REPORTED but excluded from
 *     correctness scoring (they have no approved expected points yet)
 *   - retrieval runs against MASTER material only (school_id null) — no student
 *     data is read or written; the script performs SELECTs and model calls only
 *
 * Usage (on the machine that reaches Ollama + Supabase):
 *   node --env-file=.env.local scripts/eval/run-tutor-eval.mjs \
 *        [--golden eval/golden-set.jsonl] [--model <name>] [--limit N]
 *        [--judge <model>] [--only approved|all] [--tag <label>]
 *        [--timeout <ms>]  (default 285000 — cold 8B load + full generation
 *        on an RTX 3050 needs far more than the old 120 s; warm the model
 *        first with: ollama run llama3.1:8b "hi")
 *
 * Results: eval/results/tutor-eval-<timestamp>[-<tag>].{json,md}
 * The production model is NOT changed by this script (read-only evaluation).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  requireEnv, loadGoldenSet, resolveScope, retrieve, buildEvalSystemPrompt, buildEvalUserPrompt,
  chatJson, modelStats, coverage, formatCheck, citationCheck, competitiveCheck, retrievalHit,
  percentile, DEFAULT_CHAT_MODEL, flag, hasFlag
} from './lib.mjs'

const goldenPath = flag('golden', 'eval/golden-set.jsonl')
const model = flag('model', DEFAULT_CHAT_MODEL)
// Cold RTX 3050 reality: llama3.1:8b needs 40-70 s just to LOAD before the
// first token, and a full four-approach JSON answer (num_predict 2300) can
// take 60-120 s more. The app route already raised ITS budget to 285 s for
// exactly this reason; the eval must not keep a 120 s default or every entry
// after an idle period dies with "aborted due to timeout".
// This is a LOCAL script — no serverless platform kill applies (unlike the
// app route). 420s absorbs laptop-GPU thermal throttling on long runs.
const timeoutMs = Number(flag('timeout', 420000))
const judgeModel = flag('judge', null)
const limit = Number(flag('limit', Infinity))
const tag = flag('tag', null)
const only = flag('only', 'all') // 'approved' = score only entries with expected points

const entries = loadGoldenSet(goldenPath).slice(0, Number.isFinite(limit) ? limit : undefined)
console.log(`Golden entries: ${entries.length} · model: ${model}${judgeModel ? ` · judge: ${judgeModel}` : ''} · per-call timeout: ${Math.round(timeoutMs / 1000)}s`)

const admin = requireEnv()
const results = []
let retrievalBlocked = 0

for (const entry of entries) {
  const row = {
    id: entry.id,
    status: entry.status ?? 'draft_needs_teacher',
    question: entry.question,
    board: entry.board ?? null,
    class_grade: entry.class_grade ?? null,
    subject: entry.subject ?? null,
    chapter_title: entry.chapter_title ?? null,
    expected_answer_case: entry.expected_answer_case ?? null,
    competitive_only: entry.competitive_only
  }
  try {
    const scope = await resolveScope(admin, entry)
    if (!scope) {
      row.skipped = 'scope_not_in_db'
      results.push(row)
      console.log(`- ${entry.id}: SKIP (board/class/subject not found in DB — seed the curriculum first)`)
      continue
    }
    row.resolved = { subject_id: scope.subjectId, chapter_id: scope.chapterId, board: scope.boardName, board_matched: scope.boardMatched }
    // Chapter titles for honest retrieval-hit matching (see retrievalHit).
    const { data: chapterRows } = await admin.from('chapters').select('id, title').eq('subject_id', scope.subjectId)
    const chapterTitles = new Map((chapterRows ?? []).map((c) => [c.id, c.title]))
    if (scope.hasChapters === false) {
      row.skipped = 'subject_has_no_chapters_in_db'
      results.push(row)
      console.log(`- ${entry.id}: SKIP (${scope.subjectName} has no ingested chapters yet — ingest the textbook first)`)
      continue
    }

    // --- retrieval ---
    const { passages, semantic } = await retrieve(admin, {
      query: entry.question,
      subjectId: scope.subjectId,
      chapterId: scope.chapterId
    })
    row.semantic_available = semantic
    row.passages_returned = passages.length
    row.retrieval = retrievalHit(entry, passages, chapterTitles)
    if (passages.length === 0) retrievalBlocked++

    // --- answer ---
    const system = buildEvalSystemPrompt({
      boardName: scope.boardName,
      grade: scope.grade,
      subjectName: scope.subjectName,
      chapterTitle: entry.chapter_title ?? null
    })
    // One automatic retry with a cooldown on timeout: long runs throttle the
    // laptop GPU (clocks drop after ~15 min of continuous generation), so a
    // 20 s pause often rescues the entry without manual intervention.
    let res = await chatJson(model, system, buildEvalUserPrompt(passages, entry.question), timeoutMs)
    if (!res.ok && res.error?.includes('timeout')) {
      console.log(`  · ${entry.id}: timeout — cooling down 20 s, then retrying once…`)
      await new Promise((r) => setTimeout(r, 20_000))
      const retried = await chatJson(model, system, buildEvalUserPrompt(passages, entry.question), timeoutMs)
      if (retried.ok || retried.error?.includes('timeout')) res = retried
    }
    row.latency_ms = res.latencyMs
    if (!res.ok) {
      row.error = res.error
      if (res.error?.includes('timeout')) row.timed_out = true
      results.push(row)
      console.log(
        `- ${entry.id}: ERROR ${res.error}` +
          (res.error?.includes('timeout')
            ? ' — GPU likely thermally throttled: let it cool, ensure the power plan is High Performance, or raise --timeout'
            : '')
      )
      continue
    }
    row.parse_ok = res.parsed != null
    if (!res.parsed) {
      row.parse_error = res.parseError ?? 'unparseable'
      results.push(row)
      console.log(`- ${entry.id}: PARSE FAILED`)
      continue
    }
    const parsed = res.parsed
    row.answer_case = String(parsed.answer_case ?? '')
    row.answer_case_match =
      entry.expected_answer_case == null ? null : row.answer_case === entry.expected_answer_case
    row.summary = String(parsed.summary ?? '').slice(0, 300)

    // --- metrics ---
    const answerText =
      [parsed.summary, ...(parsed.approaches ?? []).flatMap((a) => [a?.label, ...(a?.steps ?? []), a?.answer])]
        .map(String)
        .join(' ') || ''
    // Persist the FULL answer text (summary + every approach step/answer) in
    // the results JSON so per-entry diagnosis never requires re-running.
    row.answer_text = answerText.slice(0, 8000)
    row.coverage = coverage(entry, answerText) // null when no approved points yet
    row.format = formatCheck(parsed)
    row.citations = citationCheck(parsed, passages)
    row.competitive = competitiveCheck(parsed, entry)

    // --- optional second rater (model-judged, never ground truth) ---
    if (judgeModel && entry.expected_points?.length) {
      const judge = await chatJson(
        judgeModel,
        'You are a strict exam-marking rubric rater. Output ONLY JSON: {"points":[{"index":0,"covered":true,"evidence":"quote from the answer"}],"notes":"..."}. A point is covered only if the answer states its substance, not merely related words.',
        `EXPECTED POINTS:\n${entry.expected_points.map((v, i) => `${i}. ${(v ?? []).join(' OR ')}`).join('\n')}\n\nANSWER:\n${answerText.slice(0, 6000)}`,
        timeoutMs
      )
      row.judge = judge.parsed ? { points: judge.parsed.points, notes: judge.parsed.notes } : { error: judge.error ?? judge.parseError }
    }

    results.push(row)
    const cov = row.coverage ? `${Math.round(row.coverage.score * 100)}%` : 'n/a'
    console.log(`- ${entry.id}: case=${row.answer_case} cov=${cov} cites ${row.citations.valid}/${row.citations.cites} fmt=${row.format.ok ? 'ok' : row.format.problems.length + ' problems (' + row.format.problems[0] + ')'} ${row.retrieval.hit ? `hit@${row.retrieval.first_hit_rank}` : 'MISS'} ${row.latency_ms}ms`)
  } catch (err) {
    row.error = err?.message ?? String(err)
    results.push(row)
    console.log(`- ${entry.id}: ERROR ${row.error}`)
  }
}

// --- aggregate -----------------------------------------------------------------
const scoredFinal = only === 'approved' ? results.filter((r) => r.coverage) : results
const latencies = scoredFinal.filter((r) => r.latency_ms).map((r) => r.latency_ms)
const summary = {
  ran_at: new Date().toISOString(),
  model,
  judge: judgeModel,
  golden_file: goldenPath,
  entries: results.length,
  scope_not_in_db: results.filter((r) => r.skipped === 'scope_not_in_db').length,
  skipped_no_chapters: results.filter((r) => r.skipped === 'subject_has_no_chapters_in_db').length,
  needs_teacher: results.filter((r) => r.status === 'draft_needs_teacher').length,
  errors: results.filter((r) => r.error).length,
  parse_failures: results.filter((r) => r.parse_ok === false).length,
  answer_case_accuracy: pct(results.filter((r) => r.answer_case_match === true).length, results.filter((r) => r.answer_case_match != null).length),
  mean_point_coverage: mean(scoredFinal.map((r) => r.coverage?.score).filter((v) => v != null)),
  citation_validity: (() => {
    const rs = results.filter((r) => r.citations)
    return { answers_with_citations: rs.filter((r) => r.citations.valid > 0).length, invalid_citation_answers: rs.filter((r) => r.citations.invalid > 0 || r.citations.inline_invalid.length > 0).length }
  })(),
  format_compliance: pct(results.filter((r) => r.format?.ok).length, results.filter((r) => r.format).length),
  competitive: (() => {
    const rs = results.filter((r) => r.competitive?.applicable)
    return { applicable: rs.length, ok: rs.filter((r) => r.competitive.ok).length }
  })(),
  retrieval: {
    semantic_available_pct: pct(results.filter((r) => r.semantic_available).length, results.filter((r) => r.semantic_available != null).length),
    empty_retrieval_questions: retrievalBlocked,
    hit_pct: pct(results.filter((r) => r.retrieval?.hit).length, results.filter((r) => r.retrieval).length),
    mean_first_hit_rank: mean(results.map((r) => r.retrieval?.first_hit_rank).filter((v) => v != null))
  },
  latency_ms: { p50: percentile(latencies, 50), p95: percentile(latencies, 95) },
  model_stats: await modelStats()
}

function pct(a, b) { return b > 0 ? a / b : null }
function mean(arr) { return arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : null }
function fmtP(v) { return v == null ? '—' : `${Math.round(v * 100)}%` }

// --- report --------------------------------------------------------------------
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + (tag ? `-${tag}` : '')
const outJson = `eval/results/tutor-eval-${stamp}.json`
const outMd = outJson.replace('.json', '.md')
mkdirSync(dirname(outJson), { recursive: true })
writeFileSync(outJson, JSON.stringify({ summary, results }, null, 2))

const md = [
  `# Tutor evaluation — ${summary.ran_at}`,
  ``,
  `Model: \`${model}\`${judgeModel ? ` · judge: \`${judgeModel}\`` : ''} · golden set: \`${goldenPath}\` (${summary.entries} entries, ${summary.needs_teacher} awaiting teacher approval)`,
  ``,
  `| Metric | Value |`,
  `|---|---|`,
  `| Answer-case accuracy | ${fmtP(summary.answer_case_accuracy)} |`,
  `| Mean expected-point coverage | ${fmtP(summary.mean_point_coverage)} (deterministic lexical; ${judgeModel ? 'model judge included per-row' : 'no judge'}) |`,
  `| Format compliance | ${fmtP(summary.format_compliance)} |`,
  `| Retrieval hit rate | ${fmtP(summary.retrieval.hit_pct)} (semantic available ${fmtP(summary.retrieval.semantic_available_pct)}) |`,
  `| Invalid-citation answers | ${summary.citation_validity.invalid_citation_answers} |`,
  `| Competitive labelling ok | ${summary.competitive.ok}/${summary.competitive.applicable} applicable |`,
  `| JSON parse failures | ${summary.parse_failures} |`,
  `| Latency p50 / p95 | ${summary.latency_ms.p50 ?? '—'} / ${summary.latency_ms.p95 ?? '—'} ms |`,
  ``,
  ...results.map((r) => {
    const bits = [`### ${r.id} (${r.status})`, `- case: ${r.answer_case ?? r.error ?? '—'}${r.answer_case_match != null ? (r.answer_case_match ? ' ✓' : ' ✗ (expected ' + r.expected_answer_case + ')') : ''}`]
    if (r.coverage) bits.push(`- expected points covered: ${r.coverage.per_point.map((v) => (v ? '✓' : '✗')).join(' ')} → ${Math.round(r.coverage.score * 100)}%`)
    if (r.format && !r.format.ok) bits.push(`- format problems: ${r.format.problems.join('; ')}`)
    if (r.citations) bits.push(`- citations: ${r.citations.valid}/${r.citations.cites} valid${r.citations.invalid_ids.length ? `, INVALID: ${r.citations.invalid_ids.join(',')}` : ''}`)
    if (r.retrieval) bits.push(`- retrieval: ${r.retrieval.hit ? `hit @${r.retrieval.first_hit_rank}` : 'MISS'} (semantic: ${r.semantic_available ? 'yes' : 'no'})`)
    if (r.latency_ms) bits.push(`- latency: ${r.latency_ms} ms`)
    if (r.judge) bits.push(`- judge: ${r.judge.error ? 'error: ' + r.judge.error : (r.judge.points ?? []).map((p) => (p.covered ? '✓' : '✗')).join(' ')}`)
    return bits.join('\n')
  })
].join('\n')
writeFileSync(outMd, md)
console.log(`\nWrote ${outJson} and ${outMd}`)
console.log(JSON.stringify(summary, null, 2))
