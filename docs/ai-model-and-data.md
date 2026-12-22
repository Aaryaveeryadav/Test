# Connecting the AI — and "training" it on your data

Two different ideas get called "training the model on our data". Pick the right one before spending days on the wrong one.

## A. What you almost certainly want: RAG (already built into Sahayak)

**Retrieval-Augmented Generation** = the model doesn't memorise your books; it *reads* them at question time and cites them. This is what Sahayak does, and it is the right tool because:

- **Citations**: every answer points at the exact passage/page it used — a hard product requirement. A fine-tuned model cannot cite pages; it blurs the source into its weights.
- **Updates are instant**: add a new chapter PDF → it is searchable seconds later. Fine-tuning would need retraining for every change.
- **Fits the hardware**: retrieval runs on a database; only the answer step needs the GPU. Full fine-tuning of an 8B model cannot run on an RTX 3050 at all (it has 4–8 GB VRAM; you'd need 40+ GB or multi-day cloud training).

**"Teaching Sahayak your data" therefore means filling the retrieval store:**

1. **Documents** (the big one): Master → *Books & documents* → upload NCERT chapter PDFs (text-based, not scans) → *Extract text* → review pages → *Approve & index*. Chunks are embedded with `nomic-embed-text` on your GPU box and become the tutor's textbook. If the model is offline during upload, chunks still index keyword-only and gain vectors at the next indexing run.
2. **PYQs**: Master → *Curriculum → Previous-year questions* — each saved PYQ (question + model answer) is automatically turned into a cited, searchable chunk.
3. **Answer store pre-warm** (optional but recommended): on the RTX box, from the repo root:
   ```
   node --env-file=.env.local scripts/build-answer-store.mjs --limit 25
   ```
   This generates ≥4-approach answers for PYQs *in advance*, so students get instant ⚡ answers even when the GPU is asleep. Use `--verified` only for answers a human has checked against the book.

## B. What "fine-tuning" would actually mean (and why we're not doing it now)

Fine-tuning = teaching a base model new behaviour by gradient training on Q&A pairs. Honest assessment for this project:

- An RTX 3050 can, at best, QLoRA-train a **1–3 B** model (e.g. Qwen2.5-3B) with long runtimes and worse quality than llama3.1:8b + retrieval.
- A fine-tuned model **cannot produce per-paragraph citations**, so the platform's honesty/grounding contract breaks.
- If you ever revisit this: the sane path is Google Colab (T4/A100) → QLoRA on a small instruct model with ~1–5k curated Q&A pairs from your PYQ bank → export GGUF → `ollama create sahayak-tutor -f Modelfile` on the 3050 → set `OLLAMA_CHAT_MODEL=sahayak-tutor`. Treat this as a v2 experiment, not the launch path.

## C. Bringing the local model online (the actual missing piece)

The tutor engine is **Ollama on the RTX 3050 machine** — no API key, no cloud, ever. To connect it:

1. On the GPU machine (Windows): install Ollama from <https://ollama.com/download>, then in a terminal:
   ```
   ollama pull llama3.1:8b
   ollama pull nomic-embed-text
   ollama serve
   ```
2. Give the internet a door to it — pick one:
   - `cloudflared tunnel --url http://localhost:11434` (free, no account; download cloudflared from <https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/>)
   - `ngrok http 11434` (free account at ngrok.com)
   - or a port-forward on your router to the PC's LAN IP (advanced; keep 11434 unexposed to the raw internet — prefer a tunnel).
3. The tunnel prints a URL like `https://xxxx.trycloudflare.com`. **Paste that URL into the chat** — it gets set as `OLLAMA_BASE_URL` on Vercel and the tutor goes live: model-health dot turns green, four-approach answers start, document uploads embed properly.
4. Test it on the same machine (sanity check the tunnel works):
   ```
   curl https://xxxx.trycloudflare.com/api/tags
   ```

Notes:
- Keep the GPU machine awake (Windows power settings) and `ollama serve` running; the platform shows "Tutor model offline" gracefully when it isn't.
- If the tunnel URL changes (free tunnels are ephemeral), just paste the new one — it's a 2-minute env update.
- Throughput: 2 concurrent model requests by default (`AI_MAX_CONCURRENT`), fair-use 5 questions/5 min and 30/day per student; the answer store keeps repeat questions free.

## D. Order of operations (checklist)

1. ☐ Tunnel Ollama → paste URL here → I set the env + redeploy → `/student/tutor` shows "Tutor model online (local)".
2. ☐ Upload 2–3 NCERT chapter PDFs for Science/Maths Class 10 → extract → review → approve & index.
3. ☐ Add PYQs (or load the demo set) so chunk + answer-store material exists.
4. ☐ Run `scripts/build-answer-store.mjs` on the GPU box for instant answers.
5. ☐ Ask the tutor a question that's in the uploaded chapter → confirm citations + Approaches 1–4 + figure.

## E. Runbook: the tutor shows "offline" because the tunnel expired

`OLLAMA_BASE_URL` is a deployment environment value, not code. Free tunnels
(ngrok/cloudflared) rotate their URL every restart — when the stored URL dies,
every model call fails with the offline error and the health pill turns red.
This is an environment fix, never a code fix.

Exact configuration to update (Vercel → project → Settings → Environment
Variables, then redeploy so serverless functions pick the new values):

1. `OLLAMA_BASE_URL` — the NEW tunnel URL, e.g. `https://YOUR-NEW-TUNNEL.ngrok-free.dev`
   (get it from the freshly started tunnel on the GPU machine; never guess or
   reuse a stale one).
2. `OLLAMA_BASIC_AUTH` — only if the tunnel enforces basic auth. Must match the
   tunnel's own credentials exactly, format `user:password`. Leave empty for
   tunnels without basic auth.

Start the tunnel with placeholders matching those values, e.g.:

```
ngrok http 11434 --host-header="localhost:11434" --basic-auth="USER:PASSWORD" --url=https://YOUR-STATIC-URL.ngrok-free.dev
```

(ngrok's free static domain keeps the URL stable across restarts — configure
one in the ngrok dashboard so this runbook stops being needed.)

Verify, in order:

1. On the GPU box: `curl http://localhost:11434/api/tags` → Ollama itself is up.
2. Through the public tunnel: `curl https://YOUR-NEW-TUNNEL/api/tags` (with the
   same basic-auth the app sends) → the tunnel forwards.
3. In the app: open `/api/model-health` signed in → `ok: true` and the models
   list shows the chat + embed models; the tutor pill turns green.

Never paste real credentials or tunnel URLs into the repository, chat logs or
issues — they belong in the Vercel environment only.

## F. Help widget (ElevenLabs) configuration

The floating help companion (`src/components/help-agent.tsx`) is the
ElevenLabs Conversational AI widget — a separate navigation/how-to helper, NOT
part of the tutor answer pipeline (answers stay local-Ollama-only).

If the widget fails to load or its config request errors, check in this order:

1. `NEXT_PUBLIC_ELEVENLABS_AGENT_ID` is set in the Vercel environment.
   `NEXT_PUBLIC_` values are inlined at BUILD time — after changing it you must
   trigger a rebuild, not just a redeploy.
2. The agent ID exists and is published in the ElevenLabs dashboard
   (Conversational AI → your agent). A deleted or unpublished agent fails the
   widget's config request.
3. **Allowed domains**: the agent's security settings must allow the site's
   origin — production `sahayak-study.vercel.app` (and `localhost:3000` for
   development). A domain mismatch makes the config request fail even with a
   valid agent ID.
4. Content-Security-Policy: `next.config.mjs` already allows
   `https://unpkg.com` (script), `api.elevenlabs.io` (connect/frame/media) —
   if the widget error mentions CSP, verify those entries are still present.

The app hides the widget entirely when the agent ID env is unset, and mounts
it only after the custom element is defined — so a missing env degrades to
"no help widget", never a broken page.
