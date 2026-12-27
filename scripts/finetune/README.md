# Sahayak QLoRA fine-tuning guide (Class 10 Science tutor)

**Status: workflow ready, NOTHING trained.** No adapter exists. The only
honest claim this repo makes today: the dataset pipeline, the trainer, the
exporter and the comparison harness are in place and validated. Training runs
only on a GPU machine, only on teacher-reviewed data, and production
(`OLLAMA_CHAT_MODEL`) changes only if a candidate adapter **wins the eval
comparison**.

**Purpose discipline:** fine-tuning teaches response *style and format* (the
shared contract in `scripts/tutor-prompt.json`). Curriculum facts stay in the
approved retrieval corpus (documents, PYQs, teacher notes) — at inference time
the model still answers through RAG, exactly like today. A fine-tuned model
that "knows" answers from weights instead of retrieval is a failure, not a win.

---

## 1. Where the data comes from

| Stage | File | What it is |
|---|---|---|
| Curated + generated drafts | `eval/finetune/drafts/draft-{train,val,test}.jsonl` | 218 Class 10 Science + Mathematics examples (165/35/18; independent test set); numerical/equation answers solver-verified; ALL `draft_needs_teacher` |
| DB scaling | `scripts/eval/seed-draft-dataset.mjs` | pairs active PYQ questions with the best-matching approved textbook chunk → more drafts for the teacher |
| Reviewed pool | `scripts/eval/build-finetune-dataset.mjs` | ONLY teacher-approved / teacher-corrected tutor answers (≥ 50 required) — the original, strictest source |

Every row is chat-format JSONL: `messages: [{role: user}, {role: assistant}]`
plus `metadata` (chapter, qtype, board/class) and `status`.

## 2. Teacher review (the quality gate)

A draft becomes trainable **only** when `metadata.reviewed_by` is set:

```json
{ "id": "s25_ch9_mirror_numerical", "status": "draft_needs_teacher",
  "metadata": { ... "reviewed_by": "<teacher name>", "reviewed_at": "2026-..." , ...} }
```

Review checklist per row:
1. Factually correct at CBSE Class 10 level (calculations re-done by hand).
2. Units present on every quantity for numericals.
3. Answer-first (no "The question asks…" narration).
4. No invented citations — textbook-grounded vs application must stay distinguishable.
5. For DB-pairing rows: the paired chunk must actually ANSWER the question —
   if not, fix or drop the row (lexical pairing is a candidate generator, not
   an answer key).

Mark reviewed rows in place (or maintain `eval/finetune/reviewed.jsonl`).

## 3. Validate → prepare → train

```bash
# 1. structural + content validation (any machine, no GPU needed)
node scripts/eval/validate-dataset.mjs eval/finetune/drafts/draft-train.jsonl eval/finetune/drafts/draft-val.jsonl

# 2. render chat-template, gate unreviewed rows out (any machine)
python3 scripts/finetune/prepare_sft.py \
  --train eval/finetune/drafts/draft-train.jsonl \
  --val   eval/finetune/drafts/draft-val.jsonl \
  --out   eval/finetune/sft
# → currently reports "0 trainable / 43 awaiting review" — correct by design.

# 3. train (GPU machine; separate venv)
pip install -r scripts/finetune/requirements.txt
python3 scripts/finetune/train_qlora.py \
  --train eval/finetune/sft/sft_train.jsonl \
  --val   eval/finetune/sft/sft_val.jsonl \
  --base  unsloth/Llama-3.2-3B-Instruct \
  --revision <commit-sha-of-the-base> \
  --out   finetune/adapters/sahayak-style-3b-2026XXXX

The EXACT base revision is recorded in run-report.json (base_revision) — an
adapter trained on an unpinned base is not reproducible and cannot be fairly
compared.
```

GPU reality check (single RTX 3050 4 GB laptop):
- **Llama-3.2-3B QLoRA fits** (~2 GB weights at NF4 + activations, seq 1024,
  batch 1 × grad-accum 8). Expected wall time for a few hundred short rows:
  minutes-to-an-hour.
- **Llama-3.1-8B QLoRA does not fit 4 GB** (weights alone ≈ 4.7 GB). Use the
  same script on a ≥ 12 GB GPU (cloud T4/A10) if the 8B base is required.
- The adapter is saved **separately** (`finetune/adapters/<run>/`); the base
  model is never overwritten.

## 4. Export to Ollama (local, new tag only)

```bash
python3 scripts/finetune/export_ollama.py \
  --adapter finetune/adapters/sahayak-style-3b-2026XXXX \
  --base llama3.2:3b --name sahayak-sft
# if Ollama rejects the ADAPTER import, use the merged-GGUF path:
python3 scripts/finetune/export_ollama.py \
  --adapter finetune/adapters/sahayak-style-3b-2026XXXX \
  --base unsloth/Llama-3.2-3B-Instruct --name sahayak-sft --merge
```

## 5. Compare base vs candidate (before ANY production change)

```bash
# scoring set (the 10 approved golden questions):
node --env-file=.env.local scripts/eval/run-tutor-eval.mjs --golden eval/golden-set.jsonl --model llama3.1:8b
node --env-file=.env.local scripts/eval/run-tutor-eval.mjs --golden eval/golden-set.jsonl --model sahayak-sft

# head-to-head on the SAME retrieval:
node --env-file=.env.local scripts/eval/compare-models.mjs --models "llama3.1:8b,sahayak-sft"

# final gate on the HELD-OUT set (never used while tuning):
node --env-file=.env.local scripts/eval/compare-models.mjs \
     --models "llama3.1:8b,sahayak-sft" --golden eval/golden-holdout.jsonl
```

Metrics measured: expected-point coverage (scientific correctness proxy),
format compliance (four-approach JSON contract), citation validity, competitive
labelling, JSON parse reliability, latency p50/p95, VRAM residency, teacher
approval (the report tables are reviewed by a human before any decision).

Decision rule (also printed in every report): the candidate replaces the
production model ONLY if it (1) matches/beats coverage, (2) doesn't regress
citations/format, (3) doesn't regress JSON reliability, (4) fits its weights
in measured free VRAM, (5) acceptable latency — **on golden AND holdout**.
Then, and only then, a human sets `OLLAMA_CHAT_MODEL=sahayak-sft` in
`.env.local` and restarts. The eval scripts never edit configuration.
