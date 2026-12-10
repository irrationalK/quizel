-- Etappe 7 Teil D: Bilder hochladen (öffentlicher Bucket, zufällige Dateinamen).
--
-- Vorerst nur für einzeln freigeschaltete Lehrkräfte (Free-Plan: 1 GB Speicher).
-- Freischalten im SQL-Editor:
--   update private.teachers set can_upload_images = true
--   where user_id = (select id from auth.users where email = 'lehrkraft@example.org');

alter table private.teachers
  add column if not exists can_upload_images boolean not null default false;

create or replace function private.can_upload_images()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_teacher()
     and exists (
       select 1 from private.teachers t
       where t.user_id = auth.uid() and t.can_upload_images
     );
$$;

-- Für das Frontend: Darf die angemeldete Person Bilder hochladen?
create or replace function public.can_upload_images()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_upload_images();
$$;

revoke all on function public.can_upload_images() from public, anon, authenticated;
grant execute on function public.can_upload_images() to authenticated;

-- Bucket: öffentlich lesbar (Bilder erscheinen auf den Handys), höchstens 2 MB je Datei,
-- nur Rasterbilder (kein SVG – darin könnten Skripte stecken)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quiz-images', 'quiz-images', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Rechte: nur im eigenen Ordner (<user_id>/<zufall>.webp)
drop policy if exists "quiz_images_insert" on storage.objects;
create policy "quiz_images_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'quiz-images'
    and private.can_upload_images()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "quiz_images_select" on storage.objects;
create policy "quiz_images_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'quiz-images'
    and private.is_teacher()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "quiz_images_delete" on storage.objects;
create policy "quiz_images_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'quiz-images'
    and private.is_teacher()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Eigene Bilder mit Größe (für die Speicher-Übersicht und das Aufräumen)
create or replace function public.my_images()
returns table (name text, size bigint, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, coalesce((o.metadata ->> 'size')::bigint, 0), o.created_at
  from storage.objects o
  where private.is_teacher()
    and o.bucket_id = 'quiz-images'
    and (storage.foldername(o.name))[1] = auth.uid()::text
  order by o.created_at;
$$;

-- Belegter Speicher des ganzen Projekts (alle Buckets, Limit im Free-Plan: 1 GB)
create or replace function public.storage_used_bytes()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.is_teacher()
    then (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o)::bigint
  end;
$$;

revoke all on function public.my_images() from public, anon, authenticated;
revoke all on function public.storage_used_bytes() from public, anon, authenticated;
grant execute on function public.my_images() to authenticated;
grant execute on function public.storage_used_bytes() to authenticated;
