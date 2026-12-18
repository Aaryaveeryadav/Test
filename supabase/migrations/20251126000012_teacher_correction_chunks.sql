-- Migration 12: teacher corrections as traceable retrieval sources.
--
-- Every chunk produced from a teacher_reviews verdict='corrected' carries the
-- review id, so a citation can always be traced back to the exact review (and
-- through it to the teacher, school, timestamp and verdict). Fully additive:
-- no existing rows change, no re-embedding needed. Applying this migration is
-- REQUIRED before deploying the review-correction indexing code (the insert
-- would fail without the column).
--
-- Scope note: the correction chunk keeps the review's school_id (null for
-- master-wide reviews) and subject_id, so retrieval scoping in match_chunks /
-- fts_chunks applies unchanged — a correction is only retrievable inside its
-- own school + subject.

alter table public.chunks
  add column if not exists review_id uuid references public.teacher_reviews(id) on delete cascade;

create index if not exists idx_chunks_review on public.chunks(review_id);
