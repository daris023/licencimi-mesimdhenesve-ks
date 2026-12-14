-- Foto dhe PDF për temat dhe mësimet (aplikuar në Supabase si migrim "lesson_files_and_topic_images").
alter table public.topics add column if not exists image_path text;

create table public.lesson_files (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  path text not null unique,
  name text not null,
  kind text not null check (kind in ('image','pdf')),
  size int not null default 0,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.lesson_files (lesson_id, sort_order);
alter table public.lesson_files enable row level security;
create policy lesson_files_select on public.lesson_files for select to authenticated
  using (public.is_admin() or exists (select 1 from public.lessons l where l.id = lesson_id and l.published));
create policy lesson_files_admin on public.lesson_files for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.lesson_files from anon;
create trigger audit_lesson_files after insert or update or delete on public.lesson_files
  for each row execute function public.audit_trigger();

-- Ruajtje private për foto dhe PDF të mësimeve (10 MB). Lexojnë të kyçurit; shkruajnë vetëm administratorët.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-files', 'lesson-files', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy lessonfiles_read on storage.objects for select to authenticated using (bucket_id = 'lesson-files');
create policy lessonfiles_insert on storage.objects for insert to authenticated with check (bucket_id = 'lesson-files' and public.is_admin());
create policy lessonfiles_update on storage.objects for update to authenticated using (bucket_id = 'lesson-files' and public.is_admin());
create policy lessonfiles_delete on storage.objects for delete to authenticated using (bucket_id = 'lesson-files' and public.is_admin());
