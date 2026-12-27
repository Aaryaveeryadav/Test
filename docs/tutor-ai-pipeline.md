# Tutor AI pipeline — prompt, generation settings, datasets, fine-tuning, evaluation

This document is the single map of how the tutor's AI works, how it is
measured, and how a fine-tuned candidate may (someday) replace the base
model. Nothing here changes the production model configuration; every step
that could is marked **[manual]**.

---

## 1. Shared prompt and generation settings (single source of truth)

`scripts/tutor-prompt.json` — version `four-approaches-v5` — holds:
`four-approaches-v5` adds `single_approach_contract` (deliberately NOT in the
default `_render_order`: the app swaps it in for the fast first pass, while the
eval harness always renders the full four-approach contract). The full table:

| Block | Contents |
|---|---|
| `generation` | **temperature 0.2**, `num_ctx` 8192, `num_predict` 2300 ceiling (narrowed per detail tier), `keep_alive` 30m, JSON mode |
| `retrieval` | `match_count` 6 (k), `rrf_k` 60, passage cap 900 chars, history cap 400 chars |
| `prompt.*` | identity template, four `answer_case` rules, UNDERSTAND-FIRST contract (classify → format), FOUR-APPROACH contract, ANSWER-FIRST style, THEORY contract (definition/why/how/comparison tables/proofs), NUMERICAL contract (GIVEN/UNKNOWN identified; **never invent missing values**; formula → substitution with units → arithmetic → final unit; arithmetic re-checked), CLASS 10 SCIENCE FORMULAS (Ohm, power, Joule heating, series/parallel, mirror/lens, balancing), ANSWER LENGTH ladder (1/2/3/4+ marks, short/detailed requests, no padding), COMPETITIVE labelling, DIAGRAM contract, honesty rules, output schema |

**Progressive delivery + concurrent dedup**: the four approaches are no longer
one long blocking generation. `answerQuestion(..., { progressive: true })`
generates the single BEST approach first (cap 1200 tokens, prompt renders
`single_approach_contract` instead of the four-approach block); the chat shows
it immediately and the client calls `POST /api/tutor/more-approaches`, which
generates approaches 2-4 while the student reads, merges them into the stored
message, and upgrades the answer-store entry so the NEXT student gets the
complete multi-approach answer instantly. Brief (1-mark) answers and the
deterministic maths solver stay single-call. Concurrent identical questions
(two students, double-tap) share ONE generation via `src/lib/single-flight.ts`
— the answer store only dedupes SEQUENTIAL asks because it is written after
generation completes. Cost guards on the continuation endpoint: chat
ownership, a light hourly limiter, and the store acting as the
once-per-question gate. Tests: `scripts/eval/validate-progressive-answer.ts`.

**Deterministic maths solver** (`src/lib/math-solver.ts`): for Mathematics
subjects, supported questions are solved EXACTLY before the model is ever
called — exact rational arithmetic, single-variable linear equations, 2×2
systems, quadratics with exact (rational) roots, no-solution / infinite-solution
cases, and pure arithmetic with fractions and decimals. Unsupported maths falls
through to the RAG tutor. Science numericals keep the model path (units, RAG).
Answers carry a substitution verification step; the solver never invents
values.

**Detail tier**: `estimateDetailTier()` reads the student's wording ("short",
"in detail", "1 mark"…) and caps output tokens accordingly (brief 512 /
standard 1536 / extended 2300).

Consumers:
- **App**: `src/lib/ai/tutor.ts` imports the JSON and renders the system
  prompt; `src/lib/ai/ollama.ts` reads temperature/`num_predict`
  (env override `AI_NUM_PREDICT`).
- **Evaluation**: `scripts/eval/lib.mjs` renders the SAME blocks. The parity
  rule is enforced by construction — change the contract only in the JSON.

Parity guardrail: the formatting tests (`scripts/eval/validate-tutor-output.mjs`)
run the eval's deterministic checks against fixture outputs; if the mirror and
the app drift, the golden-set numbers stop being meaningful.

## 2. Answer flow (unchanged product behaviour)

1. Route (`/api/tutor`) → scope guard → answer-store lookup (instant cached
   answers) → hybrid retrieval (pgvector + FTS, RRF-fused, approved chunks
   only, teacher-excluded topics filtered) → `answerQuestion()`.
2. The model answers in exactly one of four cases: `covered` (grounded,
   [S#] citations validated against provided passages — invalid markers are
   stripped and a claimed coverage with zero valid citations downgrades to
   `application`), `application` (honest practice extension, never presented
   as book/PYQ content), `out_of_scope`, `unclear`.
3. Student UI (`tutor-chat.tsx` `ApproachFlow`): ONE approach at a time →
   "Did you understand? → Yes — quiz me" → pop quiz from `/api/learning` →
   pass ≥ threshold updates progress and unlocks the next approach; struggle
   → re-read / ask for a different explanation. Up to four genuinely distinct
   approaches. Teacher reviews and corrections surface on the message.
4. Chat history, stored answers and the teacher-review pipeline are
   untouched — saved answers keep rendering (the markdown parser is
   version-tolerant; old messages without approach sections render as plain
   markdown).

## 3. Fine-tuning data lifecycle (QLoRA, Class 10 Science)

**Rule: only teacher-reviewed rows ever become training data. Nothing has
been trained.** Sources, in trust order:

1. `scripts/eval/build-finetune-dataset.mjs` — teacher-approved/corrected
   tutor answers from `teacher_reviews` (≥ 50 required, PII-scrubbed,
   deterministic 10 % holdout).
2. Curated seed (prepared, **draft**): `eval/finetune/drafts/draft-train.jsonl`
   (38) + `draft-val.jsonl` (5) — 43 hand-written examples covering **all 13
   chapters** and all four question types (34 theory / 5 numerical / 2
   ambiguous / 2 out-of-scope), `status: draft_needs_teacher`.
3. `scripts/eval/seed-draft-dataset.mjs` — scales drafts by pairing active
   PYQ questions with the best-matching approved textbook chunk
   (**textbook/teacher-notes chunks only** — PYQ chunks contain the question
   text and are excluded; this was a real failure caught during review).

Teacher review = set `metadata.reviewed_by` (and `reviewed_at`) on approved
rows. Checklist: facts correct, units everywhere on numericals, answer-first
openings, no invented citations, DB-pairing rows actually answer the question.

Validate anytime (no GPU needed):

```bash
node --experimental-strip-types scripts/eval/validate-dataset.mjs eval/finetune/drafts/draft-train.jsonl eval/finetune/drafts/draft-val.jsonl eval/finetune/drafts/draft-test.jsonl
node --experimental-strip-types scripts/eval/validate-math-solver.ts
node --experimental-strip-types scripts/eval/validate-numeric-grading.ts
python3 scripts/finetune/prepare_sft.py --validate-only --train eval/finetune/drafts/draft-train.jsonl --val eval/finetune/drafts/draft-val.jsonl
```

Current gate result: **218 valid rows (165/35/18), 0 failures — 0 trainable**:
every row awaits `metadata.reviewed_by`. `prepare_sft.py` refuses unreviewed
rows; `train_qlora.py` refuses empty/`UNREVIEWED` training files. Splitting is
GROUP-level (related examples never separated across files) and the test set is
independent of tuning.

## 4. Training and export

Full guide: `scripts/finetune/README.md`. Short form:

- `scripts/finetune/train_qlora.py` — 4-bit NF4 QLoRA (peft + trl +
  bitsandbytes), LoRA r16 α32 on all attention+MLP projections, seq 1024,
  batch 1 × grad-accum 8, cosine LR 2e-4, 3 epochs. Saves the **adapter
  separately** (`finetune/adapters/<run>/` + `run-report.json`); the base
  model is never overwritten.
- Hardware: Llama-3.2-3B QLoRA fits the RTX 3050 4 GB; Llama-3.1-8B needs
  ≥ 12 GB (same script, `--base meta-llama/Meta-Llama-3.1-8B-Instruct`).
- `scripts/finetune/export_ollama.py` — builds a Modelfile with the shared
  generation settings and `ollama create sahayak-sft` (adapter import, or
  `--merge` → GGUF). Creates a NEW tag only.
- **[manual]** Promotion = a human sets `OLLAMA_CHAT_MODEL=sahayak-sft` in
  `.env.local` AFTER the candidate wins the comparison below. Nothing in the
  repo edits that setting.

## 5. Evaluation and comparison

- Golden scoring sets: `eval/golden-set.jsonl` — the 10 approved Science
  questions with teacher-authored expected points — and
  `eval/golden-math.jsonl` — 10 Mathematics/Science entries (the spec's four
  solver examples + AP term, probability, zeroes, ambiguous, out-of-scope,
  parallel-resistance check). NOTE: the math entries' expected points are
  authored drafts — a teacher should confirm them (they are NOT stamped
  approved, and the runner reports them as awaiting review on purpose).
- Held-out set: `eval/golden-holdout.jsonl` — 8 questions (incl. one
  ambiguous → `unclear` and one out-of-scope → refusal) used ONLY for the
  final base-vs-adapter comparison, never during tuning.
- Runners: `scripts/eval/run-tutor-eval.mjs` (retrieval + correctness +
  citations + format + reliability per model) and
  `scripts/eval/compare-models.mjs` (head-to-head, identical retrieval,
  VRAM residency, latency p50/p95, decision rule in every report).
- Metrics measured: scientific correctness (expected-point coverage),
  completeness, board-level relevance (answer-case accuracy), citation
  accuracy, JSON formatting, response time, teacher approval (the report is
  reviewed by a human; the harness never auto-approves).

```bash
node --env-file=.env.local scripts/eval/run-tutor-eval.mjs --golden eval/golden-set.jsonl
node --env-file=.env.local scripts/eval/compare-models.mjs --models "llama3.1:8b,sahayak-sft"
```

## 6. Legacy compatibility notes

- Saved answers (answer_store) and teacher reviews keep their schema; the
  answer-first style and the shared contract changed only PROMPT TEXT.
- The eval prompt mirror now renders from the same JSON — old stored
  generations remain parseable because `renderApproachesMarkdown` and the
  client `ApproachFlow` parser are unchanged.
- `TEMPERATURE`/`NUM_CTX` moved to `tutor-prompt.json`; `lib.mjs` re-exports
  the same names, so older invocations still work.

## 7. Verified vs needs-live-verification

| Item | Status |
|---|---|
| Shared prompt renders in app + eval (JSON import, version 4-approaches-v3) | ✅ typechecked; unit-tested via formatting tests |
| Temperature 0.2, `num_predict` 1536 in app + eval calls | ✅ code; needs a live sanity question |
| Formatting tests (12 fixtures incl. LaTeX/units/citation/competitive) | ✅ 12/12 pass locally |
| Golden + holdout sets authored (10 + 8, 13-chapter coverage) | ✅ validated JSONL |
| Draft datasets (43 rows, 13 chapters, 4 qtypes) + validators | ✅ validators pass; **teacher review pending** |
| QLoRA trainer/exporter syntax-checked | ✅ python AST; **training never run** (no GPU here) |
| Model comparison run (base vs adapter) | ⏳ needs Ollama — run on the GPU PC |

**Recorded baseline — llama3.1:8b on eval/golden-set.jsonl (2026-12-27, RTX 3050; second run with the fair scorer):**
entries 10/10 · 0 errors · 0 parse failures · answer-case 100% ·
mean coverage **58.8%** (was 55.3% with the old strict scorer) · citations
**10/10 answers, 0 invalid** (was 8/10 clean — the CITATION DISCIPLINE line
landed) · retrieval **100% hit, first-hit rank 1.0** (chapter-honest
matching) · format compliance 70% (g03, g07, g08 — real contract problems in
this run's outputs, now named inline) · p50 135 s, p95 186 s. Per-entry
variance is large at temp 0.2 (g04 50→25, g08 75→50, g10 0→20) — multi-point
theory answers are UNSTABLE on the base model; that instability is the
fine-tune target. g10 remains the weakest (20%).

First-run record (old scorer, superseded): coverage 55.3%, citations 8/10
clean, format 80%, hit 90% rank 1.33, p50 131 s p95 195 s.
entries 10/10 completed · parse failures 0 · answer-case accuracy 100% ·
mean expected-point coverage **55.3%** · citation validity 8/10 clean
(2 answers cited passage IDs that were not provided — the app's guardrails
strip those, the eval measures the raw model) · format compliance 80%
(2 entries, 1 problem each) · retrieval hit 90% (mean first-hit rank 1.33;
g08 parallel-resistance MISSed its chapter yet still scored 75% via other
approved passages) · latency p50 131 s, p95 195 s (only 2.25 of 6.19 GB of
the 8B model fits in 4 GB VRAM — the rest streams from RAM; keep_alive 30m
held it resident across the run). ANY fine-tuned candidate must beat these
numbers on golden AND holdout before production changes (see decision rule).
| Solver tests (33), grading tests (29), formatting tests (12), dataset validation (218 rows) | ✅ all pass locally |
| Live tutor at temperature 0.2 + detail tiers + maths solver on prod | ⏳ post-deploy checks |
| Live tutor behaviour at temperature 0.2 (quality/latency) | ⏳ run after deploy: ask 2–3 questions, compare with previous answers |
| Learning-session spinner fix, subject-preserving links | ✅ fixed; needs a quick click-through on prod |
