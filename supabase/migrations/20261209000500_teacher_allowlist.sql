-- Etappe 1 (Nachtrag): Freigabeliste für Lehrkräfte.
-- Supabase behandelt anonyme Anmeldungen als Registrierung. Damit SuS anonym beitreten können,
-- müssen Registrierungen erlaubt bleiben. Lehrkraft ist deshalb nur, wer auf dieser Liste steht –
-- selbst registrierte Konten können weder Quizze noch Spiele anlegen.
--
-- Konto freischalten (im SQL-Editor):
--   insert into private.teachers (user_id, note)
--   select id, email from auth.users where email = 'lehrkraft@example.org';

create table if not exists private.teachers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

-- Nur über SQL-Editor bzw. security-definer-Funktionen erreichbar
alter table private.teachers enable row level security;
revoke all on private.teachers from public, anon, authenticated;

create or replace function private.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (select 1 from private.teachers t where t.user_id = auth.uid());
$$;

-- Für das Frontend: Ist die angemeldete Person eine freigeschaltete Lehrkraft?
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_teacher();
$$;

revoke all on function public.is_teacher() from public, anon, authenticated;
grant execute on function public.is_teacher() to anon, authenticated;
