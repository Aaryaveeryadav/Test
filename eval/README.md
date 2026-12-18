# Tutor evaluation (golden set)

A repeatable way to measure tutor answer quality — retrieval, correctness,
citations, format, competitive labelling and reliability — without trusting a
model to grade itself, and **without inventing curriculum answers**.

## Files

| File | Purpose |
|---|---|
| `golden-set.sample.jsonl` | The FORMAT with placeholder expected points. Copy to `golden-set.jsonl` and fill in. |
| `golden-set.jsonl` | The real set a teacher maintains (not committed until filled and approved). |
| `results/` | Output of the runners (`tutor-eval-*.json/md`, `comparison-*.json/md`). |
| `finetune/` | Output of the fine-tune dataset builder (train/val/manifest). |

## Golden set format (one JSON object per line)

```jsonc
{
  "id": "gse-001",                       // stable id
  "status": "draft_needs_teacher",       // or "approved" — ONLY approved entries are scored
  "board": "CBSE", "class_grade": 10,    // must match curriculum rows seeded in the DB
  "subject": "Science",                  // subject name as it appears in the subjects table
  "chapter_title": "Light – Reflection and Refraction",
  "academic_year": "2026-2027",
  "question": "…",                       // the question students would ask
  "expected_answer_case": "covered",     // covered | application | out_of_scope | unclear
  "expected_points": [                   // ONE array of alternative phrasings PER expected point
    ["point phrased one way", "or another way"],
    ["second point"]
  ],
  "retrieval": {                         // what "the right material" means for this question
    "expect_chapter_title": "Light",
    "expect_page": [112],                // page numbers from the approved document, if known
    "expect_source_title": "",           // substring of the approved source title
    "must_contain_any": []               // phrases that MUST appear in a retrieved passage
  },
  "competitive_only": false,             // true → the answer must label competitive-only methods
  "format_notes": "",                    // extra format expectations (free text for reviewers)
  "source_doc": { "source_title": "…", "page": 112 },  // the approved source behind the points
  "notes": "teacher provenance, verification date, board marking-scheme reference"
}
```

### How a teacher fills it in (the important part)

1. **Never invent expected answers.** Open the APPROVED material the tutor is
   allowed to cite (master documents, the board textbook, PYQs already in the
   platform) and copy the exact points from there into `expected_points`.
2. Record the provenance: `source_doc` (title + page) and a note with the date
   you verified it. Entries without provenance stay
   `status: "draft_needs_teacher"` and the runners REPORT them but do not score
   their correctness.
3. For each point, write 1–3 alternative phrasings — the matcher credits a
   point when the answer expresses its substance (case-insensitive; ≥80% of the
   point's content words), not a character-exact quote.
4. `retrieval.expect_page` / `must_contain_any` are checked against what the
   retrieval actually returned, so use page numbers/phrases that exist in the
   approved document.
5. Flip `status` to `"approved"` only after verification — that is what makes
   the entry count towards scores.

Aim for ~20–30 approved entries across boards, classes, subjects and academic
years actually seeded in this deployment before drawing conclusions.

## Running

On the machine that reaches BOTH Ollama and Supabase (the GPU box or anywhere
with the tunnel + keys in `.env.local`):

```bash
# 1) end-to-end + retrieval metrics
node --env-file=.env.local scripts/eval/run-tutor-eval.mjs \
     --golden eval/golden-set.jsonl --model llama3.1:8b
# optional second rater (a model judging coverage — a rater, NOT ground truth):
node --env-file=.env.local scripts/eval/run-tutor-eval.mjs --judge llama3.1:8b

# 2) compare candidate models with identical settings (see docs/rag-quality.md)
node --env-file=.env.local scripts/eval/compare-models.mjs --models "llama3.1:8b,qwen2.5:3b"

# 3) build the fine-tune dataset (approved/corrected only; does not train)
node --env-file=.env.local scripts/eval/build-finetune-dataset.mjs
```

## What each metric means

| Metric | Deterministic definition |
|---|---|
| Retrieval hit | A passage matching `retrieval` expectations appears in the fused top-6; reported with first-hit rank and whether semantic search was available. |
| Answer-case accuracy | The model's `answer_case` equals `expected_answer_case`. |
| Point coverage | Share of approved `expected_points` credited by lexical match (per-point ✓/✗ in the MD report). |
| Citation validity | Every cited `[S#]` (in `citations` and inline in approaches) must be a passage actually provided; a "covered" verdict with zero valid citations is counted as invalid. |
| Format compliance | ≥4 approaches for covered/application, valid kinds, steps+answer present, no LaTeX commands, all approaches end at the same result. |
| Competitive labelling | For `competitive_only` entries: ≥1 label prefixed `[Competitive]` AND ≥2 board-level methods that answer the question alone. |
| Reliability | JSON parse success rate, error rate, latency p50/p95, Ollama `/api/ps` residency (weights in VRAM) for comparisons. |

## Parity note (read before trusting results)

The runners mirror the production pipeline (`src/lib/retrieval.ts`,
`src/lib/ai/tutor.ts`, `scripts/solve-policy.json`): same hybrid retrieval +
RRF, same system prompt contract, temperature 0.4, num_ctx 8192, JSON mode.
They run against **master material only** (`school_id = null`) and perform
SELECTs plus model calls only — no student data is read or written. If you
change the production prompt/retrieval settings, update the mirrors in the same
change so evaluation keeps measuring what ships.

## Current status (honest)

- `golden-set.sample.jsonl` ships with **placeholder** expected points — no
  approved evaluation answers exist yet, so correctness scores cannot be
  produced until a teacher fills and approves entries.
- The runners were syntax-checked in this sandbox but NOT executed: this
  environment cannot reach Ollama or Supabase. First real run must happen on
  the GPU box (or wherever `OLLAMA_BASE_URL` + Supabase are reachable).
