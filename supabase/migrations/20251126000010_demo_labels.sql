-- Demo-label cleanup: the demo seed marked curriculum rows with a trailing
-- " [DEMO]" marker. That marker repeated itself across every screen. This
-- migration strips the suffix from user-facing text so names read normally;
-- the "demo" nature of the data is indicated in the UI instead (a small
-- "Demo data" chip in the navigation, shown for DEMO100-seeded schools).
--
-- The answer_store question_key is derived from a normalized form of
-- question_text that already ignores a trailing " demo" token, so stripping
-- the marker here does NOT change any question_key (lookup keys stay valid).
--
-- Idempotent: each UPDATE only touches rows still ending with the marker.

update public.boards
  set name = regexp_replace(name, '\s*\[DEMO\]\s*$', '')
  where name ~* '\s*\[DEMO\]\s*$';

update public.classes
  set label = regexp_replace(label, '\s*\[DEMO\]\s*$', '')
  where label is not null and label ~* '\s*\[DEMO\]\s*$';

update public.subjects
  set name = regexp_replace(name, '\s*\[DEMO\]\s*$', '')
  where name ~* '\s*\[DEMO\]\s*$';

update public.chapters
  set title = regexp_replace(title, '\s*\[DEMO\]\s*$', '')
  where title ~* '\s*\[DEMO\]\s*$';

update public.topics
  set title = regexp_replace(title, '\s*\[DEMO\]\s*$', ''),
      description = regexp_replace(description, '\s*\[DEMO\]\s*$', '')
  where title ~* '\s*\[DEMO\]\s*$'
     or (description is not null and description ~* '\s*\[DEMO\]\s*$');

update public.textbooks
  set title = regexp_replace(title, '\s*\[DEMO\]\s*$', '')
  where title ~* '\s*\[DEMO\]\s*$';

update public.pyqs
  set question_text = regexp_replace(question_text, '\s*\[DEMO\]\s*$', '')
  where question_text ~* '\s*\[DEMO\]\s*$';

update public.answer_store
  set question_text = regexp_replace(question_text, '\s*\[DEMO\]\s*$', '')
  where question_text ~* '\s*\[DEMO\]\s*$';

update public.schools
  set name = regexp_replace(name, '\s*\[DEMO\]\s*$', '')
  where name ~* '\s*\[DEMO\]\s*$';
