# Local PDF ingest folder — DO NOT COMMIT PDFs

This folder is gitignored (except this README). It is where you drop the
chapter textbooks / previous-year papers you want to bulk-register into
Sahayak without clicking through the uploader 100+ times.

## 1. Put your PDFs here using the folder convention

```
content/pdfs/
  class-10/
    science/
      ch1-chemical-reactions.pdf
      ch10-light-reflection.pdf
    maths/
      ch3-pair-of-linear-equations.pdf
  class-12/
    physics/
      ch1-electric-charges.pdf
  pyq/
    class-10-science-2023-board.pdf
```

- **Grade** comes from a `class-10` / `class-12` (or `10` / `12`) folder.
- **Subject** is matched by folder/file name against the subjects that exist
  in master → Curriculum (e.g. a `science` folder matches subject "Science").
  A subject must EXIST in the platform first — create missing ones there
  before ingesting (files that don't match anything are skipped and reported,
  never guessed).
- **Chapter** is pinned when the filename contains `ch3` / `chapter-3`.
- **Kind**: files under `pyq/` (or with "PYQ"/"paper" in the name) become
  previous-year papers; `notes/` → teacher notes; otherwise textbook.

## 2. Create `.env.local` next to the project root (one time)

```
NEXT_PUBLIC_SUPABASE_URL=https://rumujdwudkdhtfylvzdk.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<copy from Vercel → Settings → Environment Variables>
```

Never paste the service key in chat, screenshots, or git.

## 3. Run

```bash
node --env-file=.env.local scripts/ingest-local.mjs --parse-only   # see the plan, no DB
node --env-file=.env.local scripts/ingest-local.mjs --extract      # upload + register + extract text
node --env-file=.env.local scripts/ingest-local.mjs                # upload + register only
```

Re-runs are safe — an internal ledger (`.ingested.json`) skips files already
registered, and same-title duplicates are detected server-side too.

## 4. The human step (always)

Open master → Books & documents: run **Extract text** (unless you used
`--extract`), review the pages (scanned pages are marked "needs OCR" — fix or
type them), then **Approve & index**. Only approved material is citable by
the tutor and paper builder. The script never approves anything.

## Notes

- Scanned/image-only PDFs have no text layer — they register fine but their
  pages need OCR by hand (or the chapter PDF uploader's editing flow).
- Platform document quota: 300 by default (`MAX_DOCUMENT_COUNT` in Vercel) —
  raise it if you are ingesting more than that.
- Max 25 MB per file (`MAX_UPLOAD_MB`).
