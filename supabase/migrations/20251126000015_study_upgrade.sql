-- Migration 15: Connected study experience (additive, non-destructive).
--
-- 1) practice_attempts.source gains 'paper' — attempts recorded from the
--    practice-paper builder reuse the SAME progress pipeline as every other
--    source (no competing progress definition).
-- 2) practice_papers + practice_paper_questions — student-owned paper
--    instances. Questions are SNAPSHOTTED into the paper (prompt, options,
--    key, quality fields) so later edits or re-indexing of sources can never
--    rewrite a paper the student already took.
-- 3) saved_questions — a student's own saved practice questions with small
--    tags (important / revisit / exam).
-- 4) question_flags — a student flags a practice/paper question for teacher
--    review (same spirit as messages.flag_status, for question content).
--
-- Quality rules encoded here (never invent a verified status):
--   answer_key_status 'source_paper'  — the key came with the uploaded board paper (unverified)
--   answer_key_status 'ai_generated'  — the key was produced by the local model (unverified)
--   answer_key_status 'teacher_key'   — the teacher supplied the key
--   answer_key_status 'none'          — no machine-checkable key; never auto-graded
--   auto_gradable false               — withheld from automatic grading in the app

-- ---------------------------------------------------------------------------
-- 1) Widen the attempt-source vocabulary
-- ---------------------------------------------------------------------------
alter table public.practice_attempts drop constraint if exists practice_attempts_source_check;
alter table public.practice_attempts add constraint practice_attempts_source_check
  check (source in ('pyq','teacher_question','self','assignment','paper'));

-- ---------------------------------------------------------------------------
-- 2) Practice papers
-- ---------------------------------------------------------------------------
create table if not exists public.practice_papers (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  chapter_ids uuid[] not null default '{}'::uuid[],
  duration_minutes int not null default 30 check (duration_minutes between 5 and 180),
  total_marks int not null default 0,
  difficulty text not null default 'mixed' check (difficulty in ('mixed','easy','medium','hard')),
  include_ai boolean not null default true,
  ai_question_count int not null default 0,
  status text not null default 'active' check (status in ('active','completed')),
  score int,
  max_score int,
  topic_breakdown jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists idx_papers_student on public.practice_papers(student_id, status);

create table if not exists public.practice_paper_questions (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references public.practice_papers(id) on delete cascade,
  position int not null,
  source_type text not null check (source_type in ('pyq','teacher_question','ai')),
  source_id uuid,
  topic_id uuid references public.topics(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  prompt text not null,
  options jsonb,
  correct_index int,
  model_answer text,
  explanation text,
  marks int not null default 1,
  answer_key_status text not null default 'none'
    check (answer_key_status in ('none','source_paper','ai_generated','teacher_key')),
  auto_gradable boolean not null default false,
  flag_status text not null default 'none' check (flag_status in ('none','flagged','resolved')),
  flag_note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_paper_questions_paper on public.practice_paper_questions(paper_id, position);

-- ---------------------------------------------------------------------------
-- 3) Saved questions (student-owned) with small tags
-- ---------------------------------------------------------------------------
create table if not exists public.saved_questions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  source_type text not null check (source_type in ('pyq','teacher_question','paper_question')),
  source_id uuid not null,
  practice_ref text,
  question_text text not null,
  answer_text text,
  tags text[] not null default '{}'::text[] check (tags <@ array['important','revisit','exam']::text[]),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists ux_saved_questions_source
  on public.saved_questions(student_id, source_type, source_id);
create index if not exists idx_saved_questions_student on public.saved_questions(student_id, updated_at);

-- ---------------------------------------------------------------------------
-- 4) Question flags (student → teacher review pipeline)
-- ---------------------------------------------------------------------------
create table if not exists public.question_flags (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  source_type text not null check (source_type in ('pyq','teacher_question','paper_question','quiz_question')),
  source_id uuid not null,
  practice_ref text,
  question_text text not null,
  note text,
  status text not null default 'open' check (status in ('open','resolved')),
  review_note text,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (student_id, source_type, source_id)
);
create index if not exists idx_question_flags_school on public.question_flags(school_id, status);

-- ---------------------------------------------------------------------------
-- RLS — mirrors the exam_plans pattern (owner-only; staff triage on flags)
-- ---------------------------------------------------------------------------
alter table public.practice_papers         enable row level security;
alter table public.practice_paper_questions enable row level security;
alter table public.saved_questions         enable row level security;
alter table public.question_flags          enable row level security;

create policy "papers_read_own" on public.practice_papers
  for select to authenticated
  using (student_id = auth.uid() or public.is_master());
create policy "papers_write_own" on public.practice_papers
  for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

create policy "paper_questions_read_own" on public.practice_paper_questions
  for select to authenticated
  using (exists (select 1 from public.practice_papers p where p.id = paper_id and (p.student_id = auth.uid() or public.is_master())));
create policy "paper_questions_write_own" on public.practice_paper_questions
  for all to authenticated
  using (exists (select 1 from public.practice_papers p where p.id = paper_id and p.student_id = auth.uid()))
  with check (exists (select 1 from public.practice_papers p where p.id = paper_id and p.student_id = auth.uid()));

create policy "saved_read_own" on public.saved_questions
  for select to authenticated
  using (student_id = auth.uid() or public.is_master());
create policy "saved_write_own" on public.saved_questions
  for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

create policy "flags_read_own" on public.question_flags
  for select to authenticated
  using (
    student_id = auth.uid()
    or public.is_master()
    or (
      school_id is not null
      and exists (
        select 1 from public.profiles t
        where t.id = auth.uid()
          and t.school_id = question_flags.school_id
          and t.role in ('teacher','school_admin')
      )
    )
  );
create policy "flags_insert_own" on public.question_flags
  for insert to authenticated
  with check (student_id = auth.uid());
