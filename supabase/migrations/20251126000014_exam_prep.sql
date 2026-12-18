-- Migration 14: Exam Preparation Mode (additive, fully reversible).
--
-- Three tables, all scoped to a student + subject and keyed to the EXISTING
-- curriculum (topics) — no curriculum data is duplicated or changed:
--
--   exam_plans       one ACTIVE plan per (student, subject): exam date, daily
--                    study minutes, transparent settings.
--   exam_topic_status  the student's self-set per-topic state
--                    (not_studied | needs_revision | confident | not_sure),
--                    updatable at any time.
--   exam_plan_days   the generated day-by-day schedule (tasks as JSON with
--                    per-task reasons), so plans are reviewable and
--                    recalculation only rewrites FUTURE unplanned days —
--                    completed days stay as history.
--
-- RLS (defense in depth; the app uses the service role):
--   students read/write their OWN rows; master admins can read.
--   Days/statuses are protected through their parent plan's ownership.

create table if not exists public.exam_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  exam_date date not null,
  daily_minutes int not null default 60 check (daily_minutes between 15 and 600),
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, subject_id)
);

create table if not exists public.exam_topic_status (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.exam_plans(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  status text not null check (status in ('not_studied','needs_revision','confident','not_sure')),
  updated_at timestamptz not null default now(),
  unique (plan_id, topic_id)
);

create table if not exists public.exam_plan_days (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.exam_plans(id) on delete cascade,
  day_date date not null,
  day_index int not null,
  kind text not null default 'study' check (kind in ('study','revision_buffer')),
  capacity_minutes int not null,
  tasks jsonb not null default '[]'::jsonb,
  status text not null default 'planned' check (status in ('planned','done','missed')),
  unique (plan_id, day_date)
);
create index if not exists idx_exam_days_plan on public.exam_plan_days(plan_id, day_date);
create index if not exists idx_exam_plans_student on public.exam_plans(student_id, status);

alter table public.exam_plans        enable row level security;
alter table public.exam_topic_status enable row level security;
alter table public.exam_plan_days    enable row level security;

create policy "exam_plans_read_own" on public.exam_plans
  for select to authenticated
  using (student_id = auth.uid() or public.is_master());
create policy "exam_plans_write_own" on public.exam_plans
  for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

create policy "exam_topic_status_read_own" on public.exam_topic_status
  for select to authenticated
  using (exists (select 1 from public.exam_plans p where p.id = plan_id and (p.student_id = auth.uid() or public.is_master())));
create policy "exam_topic_status_write_own" on public.exam_topic_status
  for all to authenticated
  using (exists (select 1 from public.exam_plans p where p.id = plan_id and p.student_id = auth.uid()))
  with check (exists (select 1 from public.exam_plans p where p.id = plan_id and p.student_id = auth.uid()));

create policy "exam_plan_days_read_own" on public.exam_plan_days
  for select to authenticated
  using (exists (select 1 from public.exam_plans p where p.id = plan_id and (p.student_id = auth.uid() or public.is_master())));
create policy "exam_plan_days_write_own" on public.exam_plan_days
  for all to authenticated
  using (exists (select 1 from public.exam_plans p where p.id = plan_id and p.student_id = auth.uid()))
  with check (exists (select 1 from public.exam_plans p where p.id = plan_id and p.student_id = auth.uid()));
