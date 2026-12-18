-- Migration 13: document intelligence + class range 1–12.
--
-- 1) documents.ai_meta: structured result of the local-model document
--    intelligence pass (title, chapter guess, topics, key terms, suggested
--    PYQ questions, source layer, timestamp). Written by the upload/extract
--    flow; purely additive — the review screen reads it, nothing in the
--    curriculum changes until a teacher confirms. Existing rows keep working
--    (ai_meta is nullable).
--
-- 2) classes.grade: the original check allowed 1–14 (migration 2) to leave
--    room for post-class-12 batches. The platform only models school classes,
--    so the range is tightened to 1–12. Non-destructive: existing rows
--    (grades 10 and 12) satisfy the new constraint; if any row were outside
--    1–12 this migration would fail loudly instead of hiding data.

alter table public.documents
  add column if not exists ai_meta jsonb;

alter table public.classes
  drop constraint if exists classes_grade_check;
alter table public.classes
  add constraint classes_grade_check check (grade between 1 and 12);
