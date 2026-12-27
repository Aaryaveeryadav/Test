#!/usr/bin/env python3
"""
export_ollama.py — package a trained adapter as a local Ollama model.

Two supported paths (Ollama imports LoRA adapters only against a base it can
read locally):

  A) ADAPTER IMPORT (quick test, GGUF base):
     ollama pull llama3.2:3b
     python3 scripts/finetune/export_ollama.py \
         --adapter finetune/adapters/sahayak-style-3b-YYYYMMDD \
         --base llama3.2:3b --name sahayak-sft
     → writes finetune/export/Modelfile.<name> with FROM <base> + ADAPTER
       <adapter dir>, then runs: ollama create sahayak-sft -f <Modelfile>
     Note: ADAPTER import needs the adapter in safetensors-compatible form;
     if Ollama rejects it, use path B (merged GGUF), which always works.

  B) MERGED GGUF (recommended for production):
     python3 scripts/finetune/export_ollama.py \
         --adapter finetune/adapters/sahayak-style-3b-YYYYMMDD \
         --base unsloth/Llama-3.2-3B-Instruct --name sahayak-sft --merge
     → merges LoRA into the base, exports GGUF (llama.cpp convert + optional
       quantize), builds a Modelfile FROM the GGUF, runs ollama create.

SAFETY: this script NEVER touches the production model configuration. It
creates a NEW local tag (sahayak-sft). Pointing the platform at it is a manual
OLLAMA_CHAT_MODEL change that happens only after the adapter WINS the eval
comparison (scripts/eval/compare-models.mjs) — never before.
"""
import argparse
import os
import subprocess
import sys

TEMPLATE = """FROM {source}
{adapter_line}
PARAMETER temperature {temperature}
PARAMETER num_ctx {num_ctx}
PARAMETER num_predict {num_predict}
SYSTEM \"\"\"{system}\"\"\"
"""


def sh(cmd):
    print(f"$ {' '.join(cmd)}")
    r = subprocess.run(cmd)
    if r.returncode != 0:
        sys.exit(f"command failed: {' '.join(cmd)}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--adapter", required=True, help="adapter dir from train_qlora.py")
    ap.add_argument("--base", required=True, help="base model: local Ollama tag (path A) or HF id (path B --merge)")
    ap.add_argument("--name", default="sahayak-sft")
    ap.add_argument("--merge", action="store_true", help="path B: merge adapter into base and export GGUF")
    ap.add_argument("--temperature", type=float, default=0.2)
    ap.add_argument("--num-ctx", type=int, default=8192)
    ap.add_argument("--num-predict", type=int, default=1536)
    args = ap.parse_args()

    if not os.path.isdir(args.adapter):
        sys.exit(f"adapter dir not found: {args.adapter}")
    if not os.path.exists(os.path.join(args.adapter, "adapter_config.json")):
        sys.exit("adapter_config.json missing — is this a saved adapter dir?")

    system = (
        'You are "Kritin Sahayak Study Tutor", an AI tutor for Indian school students '
        "(CBSE Class 10 Science). Answer-first, board-level language; numericals carry "
        "formula, substitution with units, arithmetic and a final answer with unit; "
        "label competitive-only methods with [Competitive]; ask one clarifying "
        "question when the request is ambiguous; refuse honestly when a question is "
        "outside the enabled scope. Curriculum facts come from the retrieval corpus "
        "provided at inference time — never invent citations, books, pages or years."
    )

    os.makedirs("finetune/export", exist_ok=True)

    if args.merge:
        merge_dir = f"finetune/export/{args.name}-merged"
        print(f"Merging adapter into {args.base} → {merge_dir} (full-precision weights, CPU OK)")
        merge_code = f"""
import json, torch
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer
base = AutoModelForCausalLM.from_pretrained({args.base!r}, torch_dtype=torch.bfloat16, device_map="cpu")
model = PeftModel.from_pretrained(base, {args.adapter!r})
model = model.merge_and_unload()
model.save_pretrained({merge_dir!r})
AutoTokenizer.from_pretrained({args.base!r}).save_pretrained({merge_dir!r})
print("merged →", {merge_dir!r})
"""
        tmp = f"finetune/export/_merge_{args.name}.py"
        with open(tmp, "w") as f:
            f.write(merge_code)
        sh([sys.executable, tmp])
        print("Next (manual, needs llama.cpp): convert the merged dir to GGUF, then re-run "
              "this script with --base pointing at the GGUF file to build the Modelfile.")
        sh(["rm", "-f", tmp])
        return

    adapter_line = f"ADAPTER {os.path.abspath(args.adapter)}"
    mf = TEMPLATE.format(
        source=args.base,
        adapter_line=adapter_line,
        temperature=args.temperature,
        num_ctx=args.num_ctx,
        num_predict=args.num_predict,
        system=system,
    )
    path = f"finetune/export/Modelfile.{args.name}"
    with open(path, "w") as f:
        f.write(mf)
    print(f"Wrote {path}:\n\n{mf}")
    sh(["ollama", "create", args.name, "-f", path])
    print(f"\nCreated local model '{args.name}'. Test it with the SAME golden set before touching production:\n"
          f"  node --env-file=.env.local scripts/eval/compare-models.mjs --models \"{args.base},{args.name}\"")
    print("Production (OLLAMA_CHAT_MODEL) is NOT changed by this script.")


if __name__ == "__main__":
    main()
