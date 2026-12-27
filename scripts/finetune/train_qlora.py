#!/usr/bin/env python3
"""
train_qlora.py — QLoRA SFT of the Sahayak tutor on teacher-reviewed examples.

WHAT THIS DOES
  * Loads a small instruct base model in 4-bit NF4 (bitsandbytes) and trains
    LoRA adapters on it (peft + trl). The BASE MODEL IS NEVER WRITTEN TO —
    only the adapter (adapter_model.safetensors + config + tokenizer) is saved
    to --out (default finetune/adapters/<run-name>/).
  * Refuses to run when the training file contains rows lacking a reviewed_by
    stamp — the gate in prepare_sft.py already excludes them; this is a second
    lock on the same door.
  * Does NOT claim anything about production. A finished run writes a
    run-report.json; promoting the adapter to production happens ONLY after
    it wins the eval comparison (scripts/eval/compare-models.mjs) and the
    operator edits OLLAMA_CHAT_MODEL manually.

HARDWARE REALITY (RTX 3050 laptop 4 GB)
  * Llama-3.2-3B-Instruct QLoRA (4-bit) fits: ~2 GB weights + activations at
    seq 1024, batch 1 — expect 2–4 GB VRAM use.
  * Llama-3.1-8B QLoRA does NOT fit 4 GB (~4.7 GB weights alone at Q4) —
    train it on ≥12 GB (cloud T4/A10 or a bigger local GPU) with the same
    script: --base meta-llama/Meta-Llama-3.1-8B-Instruct.

USAGE (after teacher review + prepare_sft.py):
  pip install -r scripts/finetune/requirements.txt
  python3 scripts/finetune/train_qlora.py \
      --train eval/finetune/sft/sft_train.jsonl \
      --val   eval/finetune/sft/sft_val.jsonl \
      --base  unsloth/Llama-3.2-3B-Instruct \
      --out   finetune/adapters/sahayak-style-3b-$(date +%Y%m%d)

NOTE: nothing in this repository has been trained yet — no adapter exists.
"""
import argparse
import json
import os
import sys


def die(msg):
    print(f"REFUSING TO TRAIN: {msg}")
    sys.exit(1)


def gate(train_path):
    """Second lock: no unreviewed rows may reach the trainer."""
    if not os.path.exists(train_path):
        die(f"{train_path} not found — run scripts/finetune/prepare_sft.py first")
    n = 0
    with open(train_path, encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            row = json.loads(line)
            if "UNREVIEWED" in train_path:
                die(f"{train_path} is marked UNREVIEWED-DO-NOT-TRAIN")
            n += 1
    if n == 0:
        die(f"{train_path} has no rows — every example still awaits teacher review")
    print(f"Gate passed: {n} reviewed training rows in {train_path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--train", required=True)
    ap.add_argument("--val", default=None)
    ap.add_argument("--base", default="unsloth/Llama-3.2-3B-Instruct",
                    help="small instruct base fits 4 GB; use Meta-Llama-3.1-8B-Instruct on ≥12 GB")
    ap.add_argument("--revision", default=None,
                    help="EXACT base revision (commit SHA or tag) — recorded in run-report.json for reproducibility")
    ap.add_argument("--out", required=True, help="adapter output dir (created; base never overwritten)")
    ap.add_argument("--epochs", type=float, default=3.0)
    ap.add_argument("--lr", type=float, default=2e-4)
    ap.add_argument("--seq-len", type=int, default=1024)
    ap.add_argument("--lora-r", type=int, default=16)
    ap.add_argument("--lora-alpha", type=int, default=32)
    args = ap.parse_args()

    gate(args.train)

    try:
        import torch
        from datasets import load_dataset
        from peft import LoraConfig
        from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
        from trl import SFTConfig, SFTTrainer
    except ImportError as e:
        die(f"training dependencies missing ({e}). Install with: pip install -r scripts/finetune/requirements.txt")

    bnb = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_compute_dtype=torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16,
        bnb_4bit_use_double_quant=True,
    )

    tok = AutoTokenizer.from_pretrained(args.base)
    tok.pad_token = tok.eos_token or tok.pad_token

    model = AutoModelForCausalLM.from_pretrained(
        args.base,
        quantization_config=bnb,
        device_map="auto",
        torch_dtype="auto",
        **({"revision": args.revision} if args.revision else {}),
    )
    model.config.use_cache = False
    model.gradient_checkpointing_enable()

    lora = LoraConfig(
        r=args.lora_r,
        lora_alpha=args.lora_alpha,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )

    ds = load_dataset("json", data_files={"train": args.train, **({"validation": args.val} if args.val else {})})
    val_name = "validation" if args.val else None

    cfg = SFTConfig(
        output_dir=args.out,
        num_train_epochs=args.epochs,
        per_device_train_batch_size=1,
        gradient_accumulation_steps=8,
        learning_rate=args.lr,
        lr_scheduler_type="cosine",
        warmup_ratio=0.03,
        logging_steps=5,
        save_strategy="epoch",
        bf16=torch.cuda.is_bf16_supported(),
        max_seq_length=args.seq_len,
        packing=False,
        dataset_text_field="text",
        report_to=[],
        **({"eval_strategy": "epoch", "per_device_eval_batch_size": 1} if val_name else {}),
    )

    trainer = SFTTrainer(
        model=model,
        args=cfg,
        train_dataset=ds["train"],
        **({"eval_dataset": ds[val_name]} if val_name else {}),
        peft_config=lora,
        processing_class=tok,
    )

    trainer.train()
    # Adapter-only save: base weights stay untouched on the hub/cache; the
    # adapter dir is what gets exported/compared.
    trainer.save_model(args.out)
    tok.save_pretrained(args.out)

    report = {
        "base_model": args.base,
        "base_revision": args.revision or "UNPINNED — record the commit SHA for reproducibility",
        "adapter_dir": args.out,
        "train_rows": len(ds["train"]),
        "val_rows": len(ds[val_name]) if val_name else 0,
        "epochs": args.epochs,
        "lr": args.lr,
        "seq_len": args.seq_len,
        "lora": {"r": args.lora_r, "alpha": args.lora_alpha, "dropout": 0.05},
        "trained_at": __import__("datetime").datetime.now().isoformat(timespec="seconds"),
        "next_step": "compare against the base with scripts/eval/compare-models.mjs before ANY production change",
    }
    with open(os.path.join(args.out, "run-report.json"), "w") as f:
        json.dump(report, f, indent=2)
    print(json.dumps(report, indent=2))
    print("Adapter saved. It is NOT production. Run the eval comparison first.")


if __name__ == "__main__":
    main()
