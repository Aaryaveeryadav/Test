# ingest-inbox

Drop raw PDF batches here for the assisted (Plan-2) ingest. The assistant
extracts text, deduplicates scans, and inserts documents + page text into
Supabase directly; the PDF binaries are intentionally **not** kept in this
repository (the originals stay on your PC, e.g. `D:\games\PROJECT\NCERT`).

- Batch 1 (CBSE Class 10 Science, 159 PDFs) was ingested on 2026-12-20 and
  the PDFs were removed from the repo afterwards to keep deploys light.
- Viewer/download of ingested documents is text-only until binaries are
  uploaded through the app; Approve & index works purely from stored page
  text.
