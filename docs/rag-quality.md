# RAG quality, model choice and deployment safety

Written against the code as it exists on `main` (commit `7f38725`, + this
branch). Every claim below is grounded in a file path; nothing is assumed.

## 1. What the pipeline actually is today

| Stage | Implementation | Notes |
|---|---|---|
| Ingestion | `src/actions/master-actions.ts` (upload → extract → review → approve) | PDF only (`%PDF-` magic check), per-page text via `src/lib/pdf.ts` (pdf.js text layer). Scanned/image PDFs have no OCR — pages are marked `needs_ocr`, editable by hand before approval. |
| Chunking | `src/lib/chunking.ts` (was a fixed 1200/150 splitter in `src/lib/rag-sync.ts`) | **Changed on this branch**: section-aware chunks (`[Section: …]` breadcrumb), equation/table-line protection, no mid-word cuts. Page numbers still preserved per chunk. Applies to documents indexed after deployment; re-indexing an existing document = re-run Extract → Approve in the master documents screen. |
| Metadata | `chunks` table (`supabase/migrations/*rag_documents.sql`) | subject_id, chapter_id, topic_id, school_id (null = master), source_type, source_title, exam_year, question_no, page_number, status. Board/class/academic-year live upstream (subjects → classes → boards; AY on school_classes) and are injected into the tutor prompt from the request scope — correct design, no duplication in the vector store. |
| Embeddings | `nomic-embed-text` via Ollama, **768 dims** (`chunks.embedding vector(768)`, HNSW cosine) | Best-effort at index time; chunks without vectors still work through keyword search. |
| Retrieval | `src/lib/retrieval.ts` → `match_chunks` (pgvector) + `fts_chunks` (Postgres FTS), fused with Reciprocal Rank Fusion (k=60), top 6 | Scoped to subject + school(+master) + chapter, excludes teacher-disabled topics, `status='approved'` only. Falls back to FTS, then naive ILIKE, when embeddings are unavailable. **No cloud fallback anywhere — by design.** |
| Answering | `src/lib/ai/tutor.ts` + `scripts/solve-policy.json` (`four-approaches-v2` on this branch) | JSON-mode chat; four-approach contract; citation guardrails in code (invalid `[S#]` stripped; "covered" without a valid citation downgrades to "application"); deterministic refusal guards before the model is ever called. |
| Answer store | `answer_store` table + `scripts/build-answer-store.mjs` | Pre-generated answers for PYQs; `verified` status reserved for human-checked answers. Students get store hits instantly; the model is only called on misses. |
| Teacher review | `teacher_reviews` (verdict approved/corrected/rejected, label board_aligned/competitive/supplementary, correction) via `src/actions/teacher-actions.ts` | **Changed on this branch**: a `corrected` verdict now indexes the teacher's own correction text as a retrieval source (`syncReviewChunk` in `src/lib/rag-sync.ts`, traceable via `chunks.review_id`, migration `20251126000012`). Approved/rejected verdicts are never indexed as material; unreviewed tutor output never becomes a source. |

## 2. Measuring quality (new on this branch)

`eval/README.md` defines the golden-set format and metrics;
`scripts/eval/run-tutor-eval.mjs` and `scripts/eval/compare-models.mjs`
execute them. Metrics: retrieval hit@k with rank, answer-case accuracy,
expected-point coverage (deterministic lexical match against teacher-approved
points; optional model judge is a second rater, never ground truth), citation
validity, four-approach format compliance, `[Competitive]` labelling
(`four-approaches-v2` adds this contract rule; both the tutor and the offline
answer-store builder read the same policy file), and reliability (parse rate,
latency, VRAM residency).

**Missing data to produce real numbers** (nothing was invented to fill this):

1. `eval/golden-set.jsonl` with teacher-approved expected points — the sample
   file has the format with placeholders. A teacher must fill points from the
   approved textbook/PYQ pages and flip `status` to `approved`.
2. A reachable Ollama + Supabase environment. The build sandbox can reach
   neither (no model server, no DB network), so the runners are syntax-checked
   but **not yet executed**. First run: on the RTX 3050 box with
   `node --env-file=.env.local scripts/eval/run-tutor-eval.mjs`.

## 3. Model comparison (safe, measured, production unchanged)

Current production chat model: `OLLAMA_CHAT_MODEL` (Vercel env; code default
`llama3.1:8b`, see `src/lib/ai/ollama.ts`). Current GPU box: RTX 3050-class,
~4 GB VRAM (the concurrency limiter in `src/lib/ai/ollama.ts` already says
"single RTX 3050"). Verify locally with `nvidia-smi` and `ollama ps` before
trusting any table below.

**Why the current model is the prime suspect for slow answers:** a Llama 3.1
8B Q4_K_M build is ≈4.7–4.9 GB of weights alone; with KV cache and activations
it cannot fit fully in 4 GB VRAM, so Ollama layer-offloads to CPU. It works,
but tokens/s drop sharply. This is exactly the case `scripts/eval/
compare-models.mjs` measures instead of assuming: it records `size_vram` from
Ollama `/api/ps` per model.

**Smaller candidates to compare (Q4_K_M approximate weights on disk):**

| Model | Weights ≈ | Fits 4 GB VRAM? | Comment |
|---|---|---|---|
| `qwen2.5:3b` | ~1.9 GB | Yes, comfortably | Strong maths/instruction following for its size — first candidate to try |
| `llama3.2:3b` | ~2.0 GB | Yes | Same family as production; stylistically closest drop-in |
| `gemma2:2b` | ~1.6 GB | Yes, most headroom | Fastest; check Hindi/maths formatting carefully in eval |
| `phi3.5:3.8b` | ~2.5 GB | Yes | Good reasoning per GB; verify JSON discipline |

Decision rule (enforced by the comparison report, not by vibes): a candidate
replaces production only when it **matches or beats expected-point coverage,
does not regress citation validity/format/parse reliability, fits its weights
fully in measured free VRAM, and keeps latency within tolerance — on the
approved golden set**. Until then the production model stays exactly as
configured. The comparison script does not touch any setting.

**num_ctx policy:** `num_ctx: 8192` is hardcoded in `src/lib/ai/ollama.ts` and
mirrored in the eval scripts. Do not raise it without evidence: the largest
realistic prompt is the system prompt (~3.5k tokens) + 6 passages × 900 chars
(~1.4k tokens) + history — well under 8192. If a future eval logs
input truncation (`prompt_eval_count` near the limit on Ollama's response
metadata), raising `num_ctx` trades linearly against KV-cache VRAM — on a 4 GB
card that is the first thing to push a model out of GPU. Record measured
prompt counts in the eval JSON before changing anything.

**OLLAMA_CHAT_MODEL stays env-configurable** (already true — no code change),
so a model switch is a Vercel env change + redeploy, not a code change.

**OLLAMA_KEEP_ALIVE:** set it in the Ollama service environment **on the GPU
box** (e.g. `OLLAMA_KEEP_ALIVE=30m` in the systemd unit / Docker env), so the
model stays resident between student questions instead of reloading from disk
every request. It is deliberately NOT added to `.env.example`/Vercel: the
deployed backend never needs it (it only calls HTTP), and putting model-server
tuning in the app's env invites drift. Keep the GPU awake with keep-alive +
the existing answer store, not with a bigger `num_ctx`.

## 4. Embeddings and reviewed data

- **Keep `nomic-embed-text` / 768 dims.** Everything works; nothing in the
  eval justifies a re-embedding. If a future change is ever necessary, it is a
  schema migration (`chunks.embedding vector(N)`), a changed `match_chunks`
  signature, a full re-extract/re-embed of every approved document, PYQ and
  note, and a versioned golden-set re-run — it must never happen silently (see
  `.env.example` → `EMBEDDING_DIM` comment and ARCHITECTURE.md → "Changing the
  local model").
- **Fine-tuning** (`scripts/eval/build-finetune-dataset.mjs`, new): builds a
  JSONL dataset from **approved and teacher-corrected answers only**; the
  teacher's correction text (not the model's original) is the target for
  `corrected` verdicts; pattern-scrubs emails/phones/URLs/long digit runs and
  reports scrub counts; keeps board/class/subject labels as metadata;
  deterministic ~10% holdout (`sha256(id) % 10`) that must never be trained
  on; **refuses to build below 50 reviewed answers** without `--allow-small`.
  Purpose is response **style and format only** — curriculum facts must stay
  in the approved retrieval corpus, because a fine-tuned model can still
  hallucinate and only retrieval carries the citations. Nothing in this repo
  starts a training run; a compatible offline training environment is a
  separate decision gated on having enough reviewed data (the script's gate
  tells you when you have it).
- **Teacher feedback does NOT change model weights automatically** — neither
  by fine-tuning nor anything else. Corrections improve responses through the
  retrieval corpus (and review labels shown to students), which is exactly
  what the platform spec requires ("only approved feedback improves
  responses").

## 5. Deployment safety (tunnel, CORS, and what this branch did NOT do)

This branch changed **no production setting, deployed nothing, altered no
live data, and exposed no endpoint**. Code ships through the normal PR →
review → merge flow; the migration below must be applied before/at deploy.

**If the model is reached through ngrok, CORS is not authentication.** CORS
headers are enforced by browsers only — every server-to-server call (the
Vercel backend → Ollama) ignores them entirely, and so does any script on the
internet that hits the tunnel URL directly. The `ngrok-skip-browser-warning`
header in `src/lib/ai/ollama.ts` only suppresses ngrok's interstitial page;
it is a convenience, not a lock. Required hardening for any tunnel:

1. **Access control on the tunnel itself**: ngrok `--basic-auth` / IP
   restrictions (the app's client half ships via the optional
   `OLLAMA_BASIC_AUTH` env var in `src/lib/ai/ollama.ts` — set it to the same
   `user:password` and redeploy before enabling `--basic-auth` on ngrok), or
   restrictions, or prefer a private mesh (Tailscale/WireGuard) so the model
   server is not public at all. Keep Ollama bound to `127.0.0.1` and let the
   tunnel terminate in front of it.
2. **Rate limits**: ngrok free tier has no meaningful per-IP throttling for
   your traffic patterns — put a small reverse proxy with rate limiting in
   front of Ollama, and rely on the app's existing fail-closed rate limits
   (`src/lib/ratelimit.ts`) + `AI_MAX_CONCURRENT=2` to bound request storms.
3. **Rotation**: a tunnel URL that leaks is a credential — rotate it, don't
   patch it. Prefer a static domain you can revoke.
4. The generic wildcard-CORS idea remains rejected: it would expose the GPU
   to the open internet while protecting nothing (see §5 sentence one).

## 6. Migration / re-indexing required

| Item | Required? | When |
|---|---|---|
| Migration `20251126000012_teacher_correction_chunks.sql` (additive: `chunks.review_id` + index) | Yes — before deploying the review-indexing code | Apply via Supabase (connector/dashboard). Non-destructive; no re-embedding. |
| Re-index existing documents for section-aware chunks | Optional | Only for documents where section-level retrieval matters; per document: Extract → Approve (re-embeds that document). No schema change. |
| Re-embed everything | **No** | Embedding model unchanged. |
| Production model change | **No** | Until the comparison (§3) passes the decision rule on an approved golden set. |

## 7. Clear steps for a later deployment

1. Fill + approve the golden set (`eval/README.md` §"How a teacher fills it").
2. On the GPU box: apply the tunnel hardening (§5), set `OLLAMA_KEEP_ALIVE`
   there, run `run-tutor-eval.mjs` → baseline report for the current model.
3. Run `compare-models.mjs --models "<current>,<candidate>"` (pull candidates
   first with `ollama pull`). Check VRAM residency + latency + metrics.
4. If (and only if) the decision rule passes: apply migration 12 in Supabase,
   merge the PR, then change `OLLAMA_CHAT_MODEL` in Vercel and redeploy. Never
   change the model and the chunker in the same deploy — re-run the golden set
   after each change separately.
5. Optionally re-index key documents (per-document Extract → Approve) to get
   section-aware chunks into retrieval.
6. When ≥50 reviewed answers exist, build the fine-tune dataset and park it —
   training stays a separate, explicitly-authorized decision.
