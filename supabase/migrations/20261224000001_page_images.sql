-- Page images: rendered bitmaps of document pages, so students can SEE the
-- diagrams, figures and graphs that text extraction loses (cited pages in
-- tutor answers, figure-dependent PYQs). Private bucket — the browser only
-- reaches images through the authenticated /api/page-image route, which
-- streams them with the service-role key after a profile check.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('page-images', 'page-images', false, 2097152, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

alter table document_pages add column if not exists image_path text;
