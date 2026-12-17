-- Migration 8: Product upgrade.
-- 1) Branches (a school can run several branches; each class section lives in one)
-- 2) Formulas section removed (table dropped); boards no longer carry a short code
-- 3) chapters.page_count (filled automatically by chapter PDF uploads)
-- 4) Platform settings (super admin controls independent/open access)
-- 5) Independent students flag on profiles
-- 6) Learning engine: topic_progress, quizzes, quiz_questions, quiz_answers,
--    teacher_reviews, topic_deadlines

-- ---------------------------------------------------------------------------
-- 1) Branches
-- ---------------------------------------------------------------------------
create table public.branches (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  address text,
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now()
);
create index idx_branches_school on public.branches(school_id);

-- Every existing school gets a "Main Branch" so existing sections keep working.
insert into public.branches (school_id, name)
select s.id, 'Main Branch' from public.schools s
where not exists (select 1 from public.branches b where b.school_id = s.id and b.name = 'Main Branch');

alter table public.school_classes add column if not exists branch_id uuid references public.branches(id) on delete set null;

-- Backfill existing sections into their school's main branch.
update public.school_classes sc
set branch_id = b.id
from public.branches b
where b.school_id = sc.school_id and b.name = 'Main Branch' and sc.branch_id is null;

-- ---------------------------------------------------------------------------
-- 2) Remove formulas section + board short codes
-- ---------------------------------------------------------------------------
drop table if exists public.formulas cascade;
alter table public.boards drop column if exists code cascade;
alter table public.chapters add column if not exists page_count int;

-- ---------------------------------------------------------------------------
-- 4) Platform settings (single row, id = 1)
-- ---------------------------------------------------------------------------
create table public.platform_settings (
  id int primary key default 1 check (id = 1),
  open_access_enabled boolean not null default true,
  open_school_id uuid references public.schools(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (id, open_access_enabled, open_school_id)
select 1, true, s.id from public.schools s where s.code = 'OPEN100'
on conflict (id) do nothing;
update public.platform_settings set open_school_id = s.id
from public.schools s
where s.code = 'OPEN100' and platform_settings.open_school_id is null;

-- ---------------------------------------------------------------------------
-- 5) Independent students
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists independent boolean not null default false;

-- ---------------------------------------------------------------------------
-- 6) Learning engine
-- ---------------------------------------------------------------------------

-- Mastery ladder per (student, topic): easy -> medium -> hard -> mastered.
create table public.topic_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete cascade,
  academic_year text,
  level text not null default 'easy' check (level in ('easy','medium','hard','mastered')),
  status text not null default 'learning' check (status in ('learning','mastered','needs_review')),
  last_score int,
  quiz_attempts int not null default 0,
  updated_at timestamptz not null default now(),
  unique (student_id, topic_id)
);
create index idx_topic_progress_student on public.topic_progress(student_id);
create index idx_topic_progress_subject on public.topic_progress(subject_id);

-- Quizzes (topic level-ups, pop quizzes after a Q&A, chapter tests, subject tests).
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('topic','pop','chapter','subject')),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  level text check (level in ('easy','medium','hard')),
  status text not null default 'active' check (status in ('active','completed')),
  score int,
  max_score int,
  source_question text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index idx_quizzes_student on public.quizzes(student_id);
create index idx_quizzes_subject on public.quizzes(subject_id);

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  position int not null default 1,
  prompt text not null,
  options jsonb,                -- MCQ options; null = short answer
  correct_index int,            -- for MCQ
  model_answer text,            -- for short answers (grading reference)
  explanation text,
  topic_id uuid references public.topics(id) on delete set null
);
create index idx_quiz_questions_quiz on public.quiz_questions(quiz_id);

create table public.quiz_answers (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  question_id uuid not null references public.quiz_questions(id) on delete cascade,
  answer_text text,
  correct boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_quiz_answers_quiz on public.quiz_answers(quiz_id);

-- Teacher reviews of AI answers/methods: verdict + classification label.
create table public.teacher_reviews (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  board_id uuid references public.boards(id) on delete set null,
  message_id uuid references public.messages(id) on delete cascade,
  answer_key text,              -- answer-store key, when the reviewed answer came from the store
  verdict text not null check (verdict in ('approved','corrected','rejected')),
  label text check (label in ('board_aligned','competitive','supplementary')),
  correction text,
  note text,
  created_at timestamptz not null default now()
);
create index idx_teacher_reviews_message on public.teacher_reviews(message_id);
create index idx_teacher_reviews_key on public.teacher_reviews(answer_key);

-- Topic completion deadlines set by teachers per class section.
create table public.topic_deadlines (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  school_class_id uuid not null references public.school_classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  due_at timestamptz not null,
  created_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (school_class_id, topic_id)
);
create index idx_topic_deadlines_class on public.topic_deadlines(school_class_id);

-- ---------------------------------------------------------------------------
-- Row Level Security (defense in depth — the backend uses the service role)
-- ---------------------------------------------------------------------------
alter table public.branches          enable row level security;
alter table public.platform_settings enable row level security;
alter table public.topic_progress    enable row level security;
alter table public.quizzes           enable row level security;
alter table public.quiz_questions    enable row level security;
alter table public.quiz_answers      enable row level security;
alter table public.teacher_reviews   enable row level security;
alter table public.topic_deadlines   enable row level security;

create policy "branches_read" on public.branches for select to authenticated using (true);
create policy "platform_settings_read" on public.platform_settings for select to authenticated using (true);

create policy "topic_progress_read_own" on public.topic_progress for select to authenticated
  using (student_id = auth.uid() or public.is_master());
create policy "quizzes_read_own" on public.quizzes for select to authenticated
  using (student_id = auth.uid() or public.is_master());
create policy "quiz_questions_read" on public.quiz_questions for select to authenticated
  using (exists (select 1 from public.quizzes q where q.id = quiz_id and (q.student_id = auth.uid() or public.is_master())));
create policy "quiz_answers_read" on public.quiz_answers for select to authenticated
  using (exists (select 1 from public.quizzes q where q.id = quiz_id and (q.student_id = auth.uid() or public.is_master())));
create policy "teacher_reviews_read" on public.teacher_reviews for select to authenticated
  using (true); -- review labels are shown to students, so all members can read verdicts
create policy "topic_deadlines_read" on public.topic_deadlines for select to authenticated using (true);

-- Answer store (created earlier ad hoc — included here so the schema is
-- reproducible from migrations alone).
create table if not exists public.answer_store (
  id uuid primary key default gen_random_uuid(),
  question_key text not null unique,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  school_id uuid references public.schools(id) on delete cascade,
  question_text text not null,
  summary text not null,
  approaches jsonb not null default '[]'::jsonb,
  citations jsonb not null default '[]'::jsonb,
  status text not null default 'drafted' check (status in ('drafted','verified')),
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
