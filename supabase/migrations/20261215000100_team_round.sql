-- Teamrunde (CLAUDE.md 6.6) und Sicherheitsabfrage.
--
-- team_round_hints: Verteilung der Antworten aus Runde 1 je Team (ohne Namen, ohne Lösung).
-- Eigene Tabelle, weil SuS nur ihre eigenen Antworten lesen dürfen (die Verteilung also nicht
-- selbst berechnen können) und die Zeile in games für alle Spieler lesbar ist. Lesen dürfen
-- nur aktive Mitglieder genau dieses Teams; schreiben nur die Lehrkraft (Host).
-- Wird mit dem Spiel bzw. Team gelöscht.

create table if not exists public.team_round_hints (
  game_id uuid not null references public.games (id) on delete cascade,
  question_index int not null check (question_index >= 0),
  team_id uuid not null references public.teams (id) on delete cascade,
  hint jsonb not null
    check (jsonb_typeof(hint) = 'object' and octet_length(hint::text) <= 32768),
  created_at timestamptz not null default now(),
  primary key (game_id, question_index, team_id)
);

create index if not exists team_round_hints_team_idx on public.team_round_hints (team_id);

-- Ist die angemeldete Person aktives Mitglied dieses Teams in diesem Spiel?
create or replace function private.is_team_member(p_game_id uuid, p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.players p
    where p.game_id = p_game_id and p.team_id = p_team_id
      and p.user_id = auth.uid() and not p.kicked
  );
$$;

-- Gehört das Team zu diesem Spiel?
create or replace function private.team_in_game(p_game_id uuid, p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.teams t where t.id = p_team_id and t.game_id = p_game_id);
$$;

revoke all on function private.is_team_member(uuid, uuid) from public;
revoke all on function private.team_in_game(uuid, uuid) from public;
grant execute on function private.is_team_member(uuid, uuid) to authenticated;
grant execute on function private.team_in_game(uuid, uuid) to authenticated;

alter table public.team_round_hints enable row level security;

drop policy if exists team_round_hints_owner_all on public.team_round_hints;
create policy team_round_hints_owner_all on public.team_round_hints
  for all to authenticated
  using (private.owns_game(game_id))
  with check (private.owns_game(game_id) and private.team_in_game(game_id, team_id));

drop policy if exists team_round_hints_member_select on public.team_round_hints;
create policy team_round_hints_member_select on public.team_round_hints
  for select to authenticated
  using (private.is_team_member(game_id, team_id));

revoke all on public.team_round_hints from public, anon, authenticated;
grant select, insert, update, delete on public.team_round_hints to authenticated;
grant all on public.team_round_hints to service_role;

-- ---------------------------------------------------------------------------
-- submit_answer: zusätzlich Beitritt während Runde 2 ablehnen
-- ---------------------------------------------------------------------------

create or replace function public.submit_answer(
  p_game_id uuid,
  p_question_index int,
  p_round int,
  p_payload jsonb,
  p_confidence int default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  g public.games;
  pl public.players;
  v_ms int;
  v_id uuid;
begin
  if auth.uid() is null then
    perform private.fail('not_authenticated');
  end if;

  select * into pl from public.players where game_id = p_game_id and user_id = auth.uid();
  if not found then
    perform private.fail('not_in_game');
  end if;
  if pl.kicked then
    perform private.fail('kicked');
  end if;

  select * into g from public.games where id = p_game_id;
  if g.status <> 'question' then
    perform private.fail('question_closed');
  end if;
  if g.current_index <> p_question_index or g.round <> p_round then
    perform private.fail('wrong_question');
  end if;
  if coalesce(g.public_question ->> 'type', '') in ('slide') then
    perform private.fail('no_answer_expected');
  end if;
  -- Toleranz 1 Sekunde für Netzlatenz (CLAUDE.md 3.3)
  if g.phase_ends_at is not null and now() > g.phase_ends_at + interval '1 second' then
    perform private.fail('time_up');
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object'
    or octet_length(p_payload::text) > 8192 then
    perform private.fail('payload_invalid');
  end if;
  if p_confidence is not null and p_confidence not between 1 and 3 then
    perform private.fail('confidence_invalid');
  end if;
  -- Teamrunde: wer erst während Runde 2 beitritt, ist ab der nächsten Frage dabei (6.6)
  if p_round = 2 and g.phase_started_at is not null and pl.joined_at > g.phase_started_at then
    perform private.fail('joined_late');
  end if;

  v_ms := least(
    greatest(0, floor(extract(epoch from (now() - coalesce(g.phase_started_at, now()))) * 1000)),
    2147483647
  )::int;

  insert into public.answers (game_id, player_id, question_index, round, payload, confidence,
    response_ms)
  values (p_game_id, pl.id, p_question_index, p_round, p_payload, p_confidence, v_ms)
  on conflict (game_id, player_id, question_index, round) do nothing
  returning id into v_id;

  if v_id is null then
    perform private.fail('already_answered');
  end if;

  update public.players set last_seen = now() where id = pl.id;

  return jsonb_build_object('answer_id', v_id, 'response_ms', v_ms);
end;
$$;

-- ---------------------------------------------------------------------------
-- set_confidence: Sicherheitsabfrage (1 sicher, 2 unsicher, 3 geraten) zur eigenen Antwort
-- nachtragen, solange die Frage noch läuft bzw. geschlossen ist (nicht mehr ab der Auflösung).
-- Die Antwort ist dann schon gespeichert – fällt die Zeit ab, geht nichts verloren.
-- ---------------------------------------------------------------------------

create or replace function public.set_confidence(
  p_game_id uuid,
  p_question_index int,
  p_round int,
  p_confidence int
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  g public.games;
  pl public.players;
begin
  if auth.uid() is null then
    perform private.fail('not_authenticated');
  end if;
  select * into pl from public.players where game_id = p_game_id and user_id = auth.uid();
  if not found then
    perform private.fail('not_in_game');
  end if;
  if pl.kicked then
    perform private.fail('kicked');
  end if;
  select * into g from public.games where id = p_game_id;
  if g.current_index <> p_question_index or g.status not in ('question', 'closed') then
    perform private.fail('question_closed');
  end if;
  if p_confidence is null or p_confidence not between 1 and 3 then
    perform private.fail('confidence_invalid');
  end if;
  update public.answers set confidence = p_confidence
    where game_id = p_game_id and player_id = pl.id
      and question_index = p_question_index and round = p_round;
  if not found then
    perform private.fail('answer_not_found');
  end if;
end;
$$;

revoke all on function public.submit_answer(uuid, int, int, jsonb, int)
  from public, anon, authenticated;
grant execute on function public.submit_answer(uuid, int, int, jsonb, int) to authenticated;
revoke all on function public.set_confidence(uuid, int, int, int) from public, anon, authenticated;
grant execute on function public.set_confidence(uuid, int, int, int) to authenticated;
