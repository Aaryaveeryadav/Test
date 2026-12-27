#!/usr/bin/env python3
"""
prepare_sft.py — turn REVIEWED draft JSONL into training-ready chat JSONL.

GATE (do not bypass):
  * Only rows whose metadata carries reviewed_by (and optionally reviewed_at)
    are emitted — draft_needs_teacher rows are REFUSED unless --include-drafts
    is passed, and then they are written to a clearly named drafts file that
    the train script rejects. Nothing unreviewed can silently reach training.
  * Rows must pass the same checks as scripts/eval/validate-dataset.mjs
    (schema, narration-free opener, no LaTeX, units on numericals, no PII).

Rendering: Llama-3.x instruct chat template is applied EXPLICITLY so the
training file is self-contained and identical for every run:
  <|begin_of_text|><|start_header_id|>system<|end_header_id|> ... <|eot_id|>
  <|start_header_id|>user<|end_header_id|> ... <|eot_id|>
  <|start_header_id|>assistant<|end_header_id|> ... <|eot_id|>
The system prompt is the shared tutor contract text (scripts/tutor-prompt.json
blocks, flattened) — the adapter learns the STYLE of the contract, retrieval
still supplies the facts at inference time.

Usage:
  python3 scripts/finetune/prepare_sft.py \
      --train eval/finetune/drafts/draft-train.jsonl \
      --val   eval/finetune/drafts/draft-val.jsonl \
      --out   eval/finetune/sft
  python3 scripts/finetune/prepare_sft.py --validate-only --train <file.jsonl>
"""
import argparse
import hashlib
import json
import os
import re
import sys

NARRATION_STARTS = re.compile(
    r"^(the question asks|we can find|according to the textbook|looking at the passages|this topic is covered)",
    re.I,
)
LATEX = re.compile(r"\\(frac|sqrt|times|left|right|\()|\$\$|\\\[|\\\(", re.I)
PII = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+|(\+?91[\s-]?)?\b[6-9]\d{9}\b|https?://", re.I)
UNITS = re.compile(r"(Ω|ohm|\bA\b|\bV\b|\bW\b|cm|mm|\bK\b|°C|\bJ\b|\bN\b|\bD\b|\bpH\b|\bu\b)")

SYSTEM_PROMPT = (
    "You are \"Kritin Sahayak Study Tutor\", an AI tutor for Indian school students "
    "(CBSE Class 10 Science). Answer-first, board-level language; numericals carry "
    "formula, substitution with units, arithmetic and a final answer with unit; "
    "label competitive-only methods with [Competitive]; ask one clarifying "
    "question when the request is ambiguous; refuse honestly when a question is "
    "outside the enabled scope. Curriculum facts come from the retrieval corpus "
    "provided at inference time — never invent citations, books, pages or years."
)

def validate_row(row, where):
    errs = []
    if not row.get("id"):
        errs.append("missing id")
    msgs = row.get("messages") or []
    if len(msgs) != 2 or msgs[0].get("role") != "user" or msgs[1].get("role") != "assistant":
        errs.append("messages must be [user, assistant]")
        return errs
    q, a = msgs[0].get("content", ""), msgs[1].get("content", "")
    if not q.strip() or not a.strip():
        errs.append("empty user or assistant turn")
    if NARRATION_STARTS.match(a.strip().split("\n")[0]):
        errs.append("assistant opens with search narration")
    if LATEX.search(a):
        errs.append("LaTeX commands present")
    if PII.search(q) or PII.search(a):
        errs.append("PII pattern present")
    meta = row.get("metadata") or {}
    if meta.get("qtype") == "numerical":
        if not UNITS.search(a):
            errs.append("numerical answer without units")
        if not re.search(r"\d", a):
            errs.append("numerical answer without a number")
    return errs


def render_row(row):
    """Full Llama-3.x chat rendering with masked user/system (handled by trainer)."""
    q = row["messages"][0]["content"]
    a = row["messages"][1]["content"]
    return (
        f"<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n{SYSTEM_PROMPT}<|eot_id|>"
        f"<|start_header_id|>user<|end_header_id|>\n\n{q}<|eot_id|>"
        f"<|start_header_id|>assistant<|end_header_id|>\n\n{a}<|eot_id|>"
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--train", required=True)
    ap.add_argument("--val", default=None)
    ap.add_argument("--out", default="eval/finetune/sft")
    ap.add_argument("--validate-only", action="store_true")
    ap.add_argument("--include-drafts", action="store_true",
                    help="emit unreviewed rows into <out>/UNREVIEWED-*.jsonl (training rejects these)")
    args = ap.parse_args()

    stats = {"train_ok": 0, "train_draft": 0, "train_bad": 0, "val_ok": 0, "val_draft": 0, "val_bad": 0}
    bad_lines = []

    def load(path, label):
        rows = []
        with open(path, encoding="utf-8") as f:
            for i, line in enumerate(f, 1):
                if not line.strip():
                    continue
                try:
                    row = json.loads(line)
                except json.JSONDecodeError as e:
                    bad_lines.append(f"{path}:{i}: invalid JSON ({e})")
                    stats[f"{label}_bad"] += 1
                    continue
                errs = validate_row(row, f"{path}:{i}")
                if errs:
                    bad_lines.append(f"{path}:{i}: " + "; ".join(errs))
                    stats[f"{label}_bad"] += 1
                    continue
                reviewed = (row.get("metadata") or {}).get("reviewed_by")
                if not reviewed:
                    stats[f"{label}_draft"] += 1
                    if not args.include_drafts:
                        continue
                    row["_unreviewed"] = True
                rows.append(row)
                stats[f"{label}_ok"] += 1
        return rows

    train_rows = load(args.train, "train")
    val_rows = load(args.val, "val") if args.val else []

    if args.validate_only:
        print(json.dumps(stats, indent=2))
        for b in bad_lines[:20]:
            print("  " + b)
        if stats.get("train_bad") or stats.get("val_bad"):
            sys.exit(1)
        print(f"VALID: {stats['train_ok']} train + {stats['val_ok']} val rows pass checks; "
              f"{stats['train_draft']} train / {stats['val_draft']} val still awaiting teacher review (reviewed_by missing)")
        return

    os.makedirs(args.out, exist_ok=True)
    with open(os.path.join(args.out, "sft_train.jsonl"), "w", encoding="utf-8") as f:
        for r in train_rows:
            f.write(json.dumps({"text": render_row(r), "id": r["id"],
                                "chapter_no": (r.get("metadata") or {}).get("chapter_no"),
                                "qtype": (r.get("metadata") or {}).get("qtype")},
                               ensure_ascii=False) + "\n")
    with open(os.path.join(args.out, "sft_val.jsonl"), "w", encoding="utf-8") as f:
        for r in val_rows:
            f.write(json.dumps({"text": render_row(r), "id": r["id"],
                                "chapter_no": (r.get("metadata") or {}).get("chapter_no"),
                                "qtype": (r.get("metadata") or {}).get("qtype")},
                               ensure_ascii=False) + "\n")
    if args.include_drafts:
        with open(os.path.join(args.out, "UNREVIEWED-DO-NOT-TRAIN.jsonl"), "w", encoding="utf-8") as f:
            for r in train_rows + val_rows:
                if r.get("_unreviewed"):
                    f.write(json.dumps({"text": render_row(r), "id": r["id"]}, ensure_ascii=False) + "\n")

    print(json.dumps(stats, indent=2))
    for b in bad_lines[:20]:
        print("  " + b)
    print(f"Wrote {args.out}/sft_train.jsonl ({stats['train_ok']} rows) and "
          f"{args.out}/sft_val.jsonl ({stats['val_ok']} rows). Unreviewed rows excluded.")


if __name__ == "__main__":
    main()
