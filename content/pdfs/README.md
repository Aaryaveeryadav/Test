# Local PDF ingest folder — DO NOT COMMIT PDFs

This folder is gitignored (except this README). It is where you drop the
chapter textbooks / previous-year papers you want to bulk-register into
Sahayak without clicking through the uploader 100+ times.

## Your existing tree can be copied AS-IS

A Windows tree like `D:\…\NCERT\CLASS 10\English\English_L&L\first flight\…`
works without renaming. The script understands:

- **`CLASS 10` / `CLASS 12`** (spaces, caps, dashes — all fine) → grade
- **Subject folders with common names/aliases**: `Maths` → Mathematics,
  `S Science` → Social Science, `sst` → Social Science, `bio` → Biology,
  `chem` → Chemistry, `phy` → Physics, `eng` → English,
  `Applied Maths` → Applied Mathematics, `Hindi` → Hindi (Course-B) in
  Class 10. Nested subfolders are walked deep — if a subfolder name
  (`first flight`, `184_English_…`) matches nothing, its parent
  (`English_L&L`) is used.
- **PYQ folders**: anything under a folder named `test papers …`,
  `pyq`, `question papers`, `papers`, `test` (or files with `PQ`, `PYQ`,
  `paper`, `question paper` in the name) is registered as a previous-year
  paper.
- **Chapter folders/files**: `ch 9`, `ch9`, `chapter-3` in a folder OR file
  name, or a leading number (`1_eng_communicative.pdf`) pins the chapter.
- **Question-paper set codes** (`31-1-1_Science`, `67-2-1 Accountancy`,
  `2_C_1 …`) are paper codes, not chapters — they become part of the title
  (`Science (set 31-1-1)`) so every set stays a separate document.
- **Medium folders**: a language-named folder UNDER a subject folder means the
  medium, not the subject — `Maths/English/ncert-…-chapter-1.pdf` registers as
  English-medium **Mathematics**, chapter 1.
- **NCERT Hindi book covers** (आरोह, वितान, अंतरा, अंतराल, स्पर्श, संचयन,
  क्षितिज, कृतिका) are read from the first pages and pin the exact course —
  Core / Elective / Course A / Course B — even when the folder just says
  `Hindi`. A course that doesn't exist in the curriculum is skipped with a
  clear message, never guessed.
- The run report ends with a **skip summary by reason** (e.g. `41 × no subject
  matched …`) for quick counting.
- **Duplicates**: files that are **byte-identical** (the exact same download
  in two variant folders) collapse to one document automatically. Files with
  the **same title but different content are all kept** — the title gets a
  suffix (`… (2)`) — because different question papers must never be dropped.
  Lookalike re-scans (same first-page text, different bytes) are registered
  but flagged in the run report for you to review.

## What the ingest reads from INSIDE each PDF (with `--extract`)

The script reads the first pages of every PDF and lets the document decide
its own context (plain pattern matching — no AI service, nothing invented):

- **Chapter name extracted from content**: a heading like `CHAPTER 4`,
  `Chapter 4 : Carbon and its Compounds`, `Ch- 4 Quadratic Equations` or
  Hindi `पाठ 4 : मन के भोले भाले बादल` gives the chapter number AND name.
  A missing chapter is **created with that name**; an existing
  placeholder-named chapter (`Chapter 4`) is **renamed** to it. Chapter
  titles a human set are never overwritten.
- **Chapter-wise vs subject-wide PYQs**: a paper whose first pages name a
  chapter is attached to that chapter; a full board paper (no chapter
  heading) stays subject-wide. The run report shows what was attached.
- Filename hints and content headings are cross-checked — disagreements are
  reported, content wins only when it carries the chapter name.

⚠ **Class 12 Hindi**: "Hindi" alone is ambiguous (Hindi Core vs Hindi
Elective) — put those files in a `Hindi Core/` or `Hindi Elective/` folder
(or include it in the file name) or they will be reported and skipped.

## 1. Put your PDFs here

```
# Windows example (adjust the repo path):
xcopy "D:\games\PROJECT\NCERT" "C:\sahayak\content\pdfs\ncert" /E /I /H /Y
```

```
content/pdfs/
  CLASS 10/
    Science/ch1-chemical-reactions.pdf
    Maths/ch3-pair-of-linear-equations.pdf
    test papers all subject/…          ← becomes kind=pyq
  CLASS 12/
    Physics/ch 9/ray-optics.pdf        ← chapter 9 from the folder name
```

## 2. Create `.env.local` next to the project root (one time)

```
NEXT_PUBLIC_SUPABASE_URL=https://rumujdwudkdhtfylvzdk.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<copy from Vercel → Settings → Environment Variables>
MAX_DOCUMENT_COUNT=1500
INGEST_BOARD=CBSE
```

- `INGEST_BOARD` (default `CBSE`) — the curriculum stores each subject once
  per board, so matching is restricted to one board; your NCERT/CBSE library
  needs no override.

Never paste the service key in chat, screenshots, or git.

## 3. Run

```bash
node --env-file=.env.local scripts/ingest-local.mjs --parse-only   # see the plan, no DB
node --env-file=.env.local scripts/ingest-local.mjs --extract      # upload + register + extract text
node --env-file=.env.local scripts/ingest-local.mjs                # upload + register only

# Staged runs (recommended for big libraries — register textbooks first,
# question papers later):
node --env-file=.env.local scripts/ingest-local.mjs --exclude "question paper,test papers,test" --extract
node --env-file=.env.local scripts/ingest-local.mjs --filter "CLASS 10/Science" --extract
```

- `--filter "a,b"` — only process files whose path contains any substring.
- `--exclude "a,b"` — skip files whose path contains any substring.
- **Byte-identical duplicates are collapsed automatically** (variant folders
  holding the same download register once; `.hashes.json` remembers).
- Re-runs are safe — the ledger (`.ingested.json`) skips registered files.
- If your unique-file count exceeds 300, add `MAX_DOCUMENT_COUNT=1500` to
  `.env.local` (the script reads it locally; default quota is 300).
- Watch storage: Supabase free tier holds ~1 GB of PDFs. Check
  Supabase → Settings → Usage before large runs.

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
