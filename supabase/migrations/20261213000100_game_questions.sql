-- Etappe 7 Teil E: Fragen-Schnappschuss je Spiel für die Auswertung.
-- Das Quiz kann später geändert oder gelöscht werden; die Auswertung braucht aber genau die
-- Fragen (mit Lösungen), die gespielt wurden. Eigene Tabelle, weil SuS die Zeile in games
-- lesen dürfen – Lösungen dürfen dort nie stehen. Wird mit dem Spiel gelöscht (14 Tage).

create table if not exists public.game_questions (
  game_id uuid primary key references public.games (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  questions jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.game_questions enable row level security;

drop policy if exists game_questions_owner_select on public.game_questions;
create policy game_questions_owner_select on public.game_questions
  for select to authenticated
  using (private.is_teacher() and owner_id = auth.uid());

-- nur lesen; geschrieben wird ausschließlich vom Trigger beim Anlegen des Spiels
revoke all on public.game_questions from public, anon, authenticated;
grant select on public.game_questions to authenticated;
grant all on public.game_questions to service_role;

create or replace function private.snapshot_game_questions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.game_questions (game_id, owner_id, questions)
  select new.id, new.owner_id, q.questions
  from public.quizzes q
  where q.id = new.quiz_id
  on conflict (game_id) do nothing;
  return new;
end;
$$;

drop trigger if exists games_snapshot_questions on public.games;
create trigger games_snapshot_questions
  after insert on public.games
  for each row execute function private.snapshot_game_questions();

-- Bestehende Spiele: Fragen aus dem (noch vorhandenen) Quiz übernehmen
insert into public.game_questions (game_id, owner_id, questions)
select g.id, g.owner_id, q.questions
from public.games g
join public.quizzes q on q.id = g.quiz_id
on conflict (game_id) do nothing;
