-- Migration 16: Curriculum rebuild (user-ordered, one-time data migration).
--
-- Replaces the original demo curriculum (one board "Central Board of Secondary
-- Education", classes 10/12, subjects Science/Mathematics C10 + Physics C12,
-- 6 demo chapters, 20 demo topics, 8 demo PYQs, 8 demo answer-store entries,
-- 4 demo PDF documents and all subject-linked demo progress) with the real
-- 9-board structure and the per-class subject lists the school decided on.
--
-- PRESERVED: every login account (+ password), both schools and their
-- branches, audit logs, platform settings.
-- RE-POINTED (not deleted): the 3 demo-student enrollments and the demo
-- teacher's assignment move onto the new class-10 section.
-- NOT INVENTED: no chapters/topics are fabricated — subjects start empty and
-- fill from real PDFs via master → Curriculum / the ingest flow.
--
-- Boards exactly as specified (9):
--   CBSE · ICSE / CISCE · Maharashtra Board · UP Board · Bihar Board ·
--   RBSE Rajasthan · MP Board · GSEB Gujarat · KSEAB Karnataka
-- Subjects per class (same list under every board):
--   10: Mathematics, Science, Social Science, Hindi (Course-B), English, Sanskrit
--   11: Mathematics, Physics, Chemistry, Biology
--   12: Mathematics, Applied Mathematics, Physics, Chemistry, Biology,
--       English, Hindi Core, Hindi Elective

-- ---------------------------------------------------------------------------
-- Phase A — the nine boards (boards.code was dropped in migration 8)
-- ---------------------------------------------------------------------------
insert into public.boards (name)
select b.name
from (values
  ('CBSE'),
  ('ICSE / CISCE'),
  ('Maharashtra Board'),
  ('UP Board'),
  ('Bihar Board'),
  ('RBSE Rajasthan'),
  ('MP Board'),
  ('GSEB Gujarat'),
  ('KSEAB Karnataka')
) as b(name)
where not exists (select 1 from public.boards x where x.name = b.name);

-- ---------------------------------------------------------------------------
-- Phase B — classes 10/11/12 under every new board
-- ---------------------------------------------------------------------------
insert into public.classes (board_id, grade, label)
select b.id, g.grade, 'Class ' || g.grade
from public.boards b
cross join (values (10), (11), (12)) as g(grade)
where b.name in ('CBSE','ICSE / CISCE','Maharashtra Board','UP Board','Bihar Board','RBSE Rajasthan','MP Board','GSEB Gujarat','KSEAB Karnataka')
on conflict (board_id, grade) do nothing;

-- ---------------------------------------------------------------------------
-- Phase C — subjects per class (162 rows: 9 boards × 18 subjects)
-- ---------------------------------------------------------------------------
insert into public.subjects (class_id, name, code)
select c.id, s.name, s.code
from public.classes c
join (values
  (10, 'Mathematics', 'MATH'),
  (10, 'Science', 'SCI'),
  (10, 'Social Science', 'SST'),
  (10, 'Hindi (Course-B)', 'HINB'),
  (10, 'English', 'ENG'),
  (10, 'Sanskrit', 'SAN'),
  (11, 'Mathematics', 'MATH'),
  (11, 'Physics', 'PHY'),
  (11, 'Chemistry', 'CHEM'),
  (11, 'Biology', 'BIO'),
  (12, 'Mathematics', 'MATH'),
  (12, 'Applied Mathematics', 'APMATH'),
  (12, 'Physics', 'PHY'),
  (12, 'Chemistry', 'CHEM'),
  (12, 'Biology', 'BIO'),
  (12, 'English', 'ENG'),
  (12, 'Hindi Core', 'HINC'),
  (12, 'Hindi Elective', 'HINE')
) as s(grade, name, code) on s.grade = c.grade
join public.boards b on b.id = c.board_id
where b.name in ('CBSE','ICSE / CISCE','Maharashtra Board','UP Board','Bihar Board','RBSE Rajasthan','MP Board','GSEB Gujarat','KSEAB Karnataka')
on conflict (class_id, code) do nothing;

-- ---------------------------------------------------------------------------
-- Phase D — fresh class sections for both schools (CBSE classes, AY 2026-2027)
--   Demo Public School → sections 'A'; Open Study → section 'OPEN'
--   Insertion ordered by grade so the Open Study "first active section"
--   (used by independent students) is class 10.
-- ---------------------------------------------------------------------------
insert into public.school_classes (school_id, class_id, branch_id, section, academic_year, status)
select sch.id, c.id,
  (select br.id from public.branches br where br.school_id = sch.id and br.name = 'Main Branch' and br.status = 'active' limit 1),
  case when sch.code = 'OPEN100' then 'OPEN' else 'A' end,
  '2026-2027', 'active'
from public.schools sch
join public.classes c on c.grade in (10, 11, 12)
join public.boards b on b.id = c.board_id and b.name = 'CBSE'
where sch.id in ('54af9f29-5d22-4dfb-a0a7-8f80dde77a99', '00468f02-95ef-4d75-84a3-c1f884c73f38')
order by sch.id, c.grade
on conflict (school_id, class_id, section, academic_year) do nothing;

-- ---------------------------------------------------------------------------
-- Phase E — class_subjects for the new sections (all subjects of the class)
-- ---------------------------------------------------------------------------
insert into public.class_subjects (school_id, school_class_id, subject_id)
select sc.school_id, sc.id, s.id
from public.school_classes sc
join public.classes c on c.id = sc.class_id
join public.boards b on b.id = c.board_id and b.name = 'CBSE'
join public.subjects s on s.class_id = c.id and s.status = 'active'
where sc.academic_year = '2026-2027' and sc.status = 'active'
  and sc.school_id in ('54af9f29-5d22-4dfb-a0a7-8f80dde77a99', '00468f02-95ef-4d75-84a3-c1f884c73f38')
on conflict (school_class_id, subject_id) do nothing;

-- ---------------------------------------------------------------------------
-- Phase F — re-point the demo students' enrollments onto the new 10-A section
-- (must happen BEFORE the old sections are deleted — enrollments cascade)
-- ---------------------------------------------------------------------------
update public.enrollments e
set school_class_id = (
  select sc.id from public.school_classes sc
  join public.classes c on c.id = sc.class_id
  join public.boards b on b.id = c.board_id
  where sc.school_id = '54af9f29-5d22-4dfb-a0a7-8f80dde77a99'
    and sc.section = 'A' and sc.academic_year = '2026-2027'
    and c.grade = 10 and b.name = 'CBSE'
  limit 1
)
where e.school_class_id = '9280660f-83d8-4537-b16c-37dc67cb591f';

-- Safety gate: all 3 enrollments must have landed on the new section before
-- anything is deleted (the migration rolls back otherwise).
do $$
declare new_section uuid;
begin
  select sc.id into new_section
  from public.school_classes sc
  join public.classes c on c.id = sc.class_id
  join public.boards b on b.id = c.board_id
  where sc.school_id = '54af9f29-5d22-4dfb-a0a7-8f80dde77a99'
    and sc.section = 'A' and sc.academic_year = '2026-2027'
    and c.grade = 10 and b.name = 'CBSE'
  limit 1;
  if new_section is null then
    raise exception 'curriculum_rebuild: new Demo class-10 section missing';
  end if;
  if (select count(*) from public.enrollments where school_class_id = new_section) <> 3 then
    raise exception 'curriculum_rebuild: expected 3 enrollments on the new section';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Phase G — the demo teacher keeps an assignment (new 10-A section + new
-- CBSE class-10 Science subject)
-- ---------------------------------------------------------------------------
insert into public.teacher_assignments (teacher_id, school_id, school_class_id, subject_id)
select '9874cf31-0b40-4c44-ae3f-e7dd259f788c',
  '54af9f29-5d22-4dfb-a0a7-8f80dde77a99',
  (select sc.id from public.school_classes sc
    join public.classes c on c.id = sc.class_id
    join public.boards b on b.id = c.board_id
   where sc.school_id = '54af9f29-5d22-4dfb-a0a7-8f80dde77a99'
     and sc.section = 'A' and sc.academic_year = '2026-2027'
     and c.grade = 10 and b.name = 'CBSE' limit 1),
  (select s.id from public.subjects s
    join public.classes c on c.id = s.class_id
    join public.boards b on b.id = c.board_id
   where b.name = 'CBSE' and c.grade = 10 and s.name = 'Science' and s.status = 'active' limit 1)
where not exists (
  select 1 from public.teacher_assignments ta
  where ta.teacher_id = '9874cf31-0b40-4c44-ae3f-e7dd259f788c'
    and ta.school_class_id = (select sc.id from public.school_classes sc
        join public.classes c on c.id = sc.class_id
        join public.boards b on b.id = c.board_id
       where sc.school_id = '54af9f29-5d22-4dfb-a0a7-8f80dde77a99'
         and sc.section = 'A' and sc.academic_year = '2026-2027'
         and c.grade = 10 and b.name = 'CBSE' limit 1));

-- ---------------------------------------------------------------------------
-- Phase H — delete the OLD data (after re-pointing).
--   Old sections first (their class_subjects cascade), then old subjects
--   (chapters, topics, PYQs, answer store, documents + pages, practice
--   attempts, chats + messages, exam plans, topic progress and overrides all
--   cascade), then the old board (its old classes cascade with it).
-- ---------------------------------------------------------------------------
delete from public.school_classes
where id in ('9280660f-83d8-4537-b16c-37dc67cb591f', '6f8aff7b-b0cd-47cb-9a71-e1001ad9d975', '2885fbb6-7d31-4813-86da-e1aac826b7d5');

delete from public.subjects
where id in ('fc8a28ac-fe94-4f41-859d-efe3318a2235', '5c02eb50-0dc6-4133-9021-315018dfda03', '2b9a6f3b-727d-4cef-b319-f28c06ffb97d');

-- answer_store.subject_id is ON DELETE SET NULL (not CASCADE), so the 8
-- hand-curated demo entries survive the delete above as orphans keyed to
-- deleted demo PYQs — remove them explicitly.
delete from public.answer_store
where subject_id is null and school_id is null and created_by is null;

delete from public.boards
where id = '9d2368c0-b0b9-44e7-a375-641c8378432d';

-- The 4 PDF files in the 'documents' storage bucket are now orphaned; the
-- bucket listing no longer references them via document rows. Bucket cleanup
-- happens in the Supabase dashboard (Storage → documents) — not in SQL, so
-- the migration cannot partially fail on storage internals.
