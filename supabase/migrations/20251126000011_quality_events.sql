-- Migration 11: quality pass (additive, non-destructive).
-- 1) mistake_notebook.practice_ref: practice-page questions (PYQs, teacher
--    questions) have no quiz_questions row, so their missed attempts are
--    deduped by a stable practice reference ("pyq:PYQ 2023 Q3", "note:<id>")
--    instead of question_id. Partial unique index keeps quiz rows unaffected.
-- 2) learning_events: clearly-defined, persisted learning events replacing
--    heuristic badge proxies:
--      comeback           — a topic that was needs_review is mastered again
--      revision_completed — a mastered topic re-passes a check (spaced review)
--    One event per (student, kind, topic, UTC day). Written only by the
--    backend (service role); students can read their own rows.

-- ---------------------------------------------------------------------------
-- 1) Practice-source mistakes
-- ---------------------------------------------------------------------------
alter table public.mistake_notebook
  add column if not exists practice_ref text;

create unique index if not exists ux_mistakes_practice_ref
  on public.mistake_notebook(student_id, practice_ref)
  where practice_ref is not null;

-- ---------------------------------------------------------------------------
-- 2) Persisted learning events
-- ---------------------------------------------------------------------------
create table if not exists public.learning_events (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('comeback', 'revision_completed')),
  topic_id uuid references public.topics(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  event_day date not null default (now() at time zone 'utc')::date,
  created_at timestamptz not null default now(),
  unique (student_id, kind, topic_id, event_day)
);
create index if not exists idx_learning_events_student
  on public.learning_events(student_id, kind, created_at);

alter table public.learning_events enable row level security;
create policy "learning_events_read_own" on public.learning_events
  for select to authenticated
  using (student_id = auth.uid() or public.is_master());
