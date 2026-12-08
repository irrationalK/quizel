-- Etappe 1: Row Level Security (CLAUDE.md 4.1).
-- SuS sind anonym angemeldet (Rolle `authenticated`, Claim is_anonymous = true).
-- SuS schreiben nie direkt in Tabellen, sondern nur über RPCs (security definer).

-- ---------------------------------------------------------------------------
-- Hilfsfunktionen (security definer, damit sich Policies nicht gegenseitig auslösen)
-- ---------------------------------------------------------------------------

-- Gehört das Spiel der angemeldeten Lehrkraft?
create or replace function private.owns_game(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_teacher() and exists (
    select 1 from public.games g
    where g.id = p_game_id and g.owner_id = auth.uid()
  );
$$;

-- Ist die angemeldete Person ein (nicht entfernter) Spieler in diesem Spiel?
create or replace function private.is_active_player(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.players p
    where p.game_id = p_game_id and p.user_id = auth.uid() and not p.kicked
  );
$$;

grant usage on schema private to anon, authenticated;
revoke all on all functions in schema private from public;
grant execute on function private.is_teacher() to anon, authenticated;
grant execute on function private.owns_game(uuid) to anon, authenticated;
grant execute on function private.is_active_player(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS aktivieren
-- ---------------------------------------------------------------------------

alter table public.quizzes enable row level security;
alter table public.team_presets enable row level security;
alter table public.games enable row level security;
alter table public.teams enable row level security;
alter table public.roster enable row level security;
alter table public.players enable row level security;
alter table public.answers enable row level security;

-- ---------------------------------------------------------------------------
-- quizzes, team_presets: nur die Besitzerin/der Besitzer (Lehrkraft)
-- ---------------------------------------------------------------------------

create policy quizzes_owner_all on public.quizzes
  for all to authenticated
  using (private.is_teacher() and owner_id = auth.uid())
  with check (private.is_teacher() and owner_id = auth.uid());

create policy team_presets_owner_all on public.team_presets
  for all to authenticated
  using (private.is_teacher() and owner_id = auth.uid())
  with check (private.is_teacher() and owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- games
-- ---------------------------------------------------------------------------

create policy games_owner_all on public.games
  for all to authenticated
  using (private.is_teacher() and owner_id = auth.uid())
  with check (private.is_teacher() and owner_id = auth.uid());

create policy games_player_select on public.games
  for select to authenticated
  using (private.is_active_player(id));

-- ---------------------------------------------------------------------------
-- teams
-- ---------------------------------------------------------------------------

create policy teams_owner_all on public.teams
  for all to authenticated
  using (private.owns_game(game_id))
  with check (private.owns_game(game_id));

create policy teams_player_select on public.teams
  for select to authenticated
  using (private.is_active_player(game_id));

-- ---------------------------------------------------------------------------
-- roster: nur Lehrkraft (SuS sehen Kürzel nur über lookup_game)
-- ---------------------------------------------------------------------------

create policy roster_owner_all on public.roster
  for all to authenticated
  using (private.owns_game(game_id))
  with check (private.owns_game(game_id));

-- ---------------------------------------------------------------------------
-- players
-- ---------------------------------------------------------------------------

create policy players_owner_all on public.players
  for all to authenticated
  using (private.owns_game(game_id))
  with check (private.owns_game(game_id));

create policy players_self_select on public.players
  for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- answers: SuS lesen nur eigene Zeilen; schreiben nur über submit_answer
-- ---------------------------------------------------------------------------

create policy answers_owner_all on public.answers
  for all to authenticated
  using (private.owns_game(game_id))
  with check (private.owns_game(game_id));

create policy answers_self_select on public.answers
  for select to authenticated
  using (
    exists (
      select 1 from public.players p
      where p.id = answers.player_id and p.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Rechte: Nicht angemeldete Besucher (anon) erreichen keine Tabelle direkt.
-- ---------------------------------------------------------------------------

revoke all on public.quizzes, public.team_presets, public.games, public.teams,
  public.roster, public.players, public.answers from anon;
