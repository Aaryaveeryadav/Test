-- Migration 9: UX reliability polish.
-- 1) Mistake Notebook: every quiz question a student answered incorrectly is
--    saved once per (student, question) so they can revisit it as a review set.
-- 2) Academic-year normalization: sections stored as a bare year ("2026")
--    are rewritten to the "2026-2027" window format used across the app.

-- ---------------------------------------------------------------------------
-- 1) Mistake notebook
-- ---------------------------------------------------------------------------
create table public.mistake_notebook (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  quiz_id uuid references public.quizzes(id) on delete set null,
  question_id uuid references public.quiz_questions(id) on delete cascade,
  prompt text not null,
  expected text,
  given text,
  explanation text,
  source text not null default 'quiz' check (source in ('quiz','pop','practice')),
  resolved boolean not null default false,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, question_id)
);
create index idx_mistakes_student on public.mistake_notebook(student_id, resolved);
create index idx_mistakes_topic on public.mistake_notebook(topic_id);

alter table public.mistake_notebook enable row level security;
create policy "mistakes_read_own" on public.mistake_notebook for select to authenticated
  using (student_id = auth.uid() or public.is_master());

-- ---------------------------------------------------------------------------
-- 2) Academic-year format: '2026' → '2026-2027' (April–March window).
--    Skip the rewrite when the target value already exists for the same
--    (school, class, section) so the unique constraint is never violated.
-- ---------------------------------------------------------------------------
update public.school_classes sc
set academic_year = concat(sc.academic_year, '-', (sc.academic_year::int + 1))
where sc.academic_year ~ '^\d{4}$'
  and not exists (
    select 1 from public.school_classes x
    where x.school_id = sc.school_id
      and x.class_id = sc.class_id
      and x.section = sc.section
      and x.academic_year = concat(sc.academic_year, '-', (sc.academic_year::int + 1))
  );
