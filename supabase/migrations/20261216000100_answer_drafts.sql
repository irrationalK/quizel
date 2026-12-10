-- Letzter Stand wird gewertet: Was SuS angefangen, aber nicht abgeschickt haben, speichert das
-- Handy laufend als Entwurf. Beim Schließen der Frage übernimmt der Host die Entwürfe aller,
-- die nicht abgeschickt haben, als Antwort (answers.auto_submitted = true).

alter table public.answers
  add column if not exists auto_submitted boolean not null default false;

create table if not exists public.answer_drafts (
  game_id uuid not null references public.games (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  question_index int not null check (question_index >= 0),
  round int not null check (round between 1 and 2),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'
    and octet_length(payload::text) <= 8192),
  updated_at timestamptz not null default now(),
  primary key (game_id, player_id, question_index, round)
);

create index if not exists answer_drafts_player_idx on public.answer_drafts (player_id);

alter table public.answer_drafts enable row level security;

-- Lehrkraft: alles im eigenen Spiel; SuS: nur den eigenen Entwurf lesen (Neuladen)
create policy answer_drafts_owner_all on public.answer_drafts
  for all to authenticated
  using (private.owns_game(game_id))
  with check (private.owns_game(game_id));

create policy answer_drafts_self_select on public.answer_drafts
  for select to authenticated
  using (
    exists (
      select 1 from public.players p
      where p.id = answer_drafts.player_id and p.user_id = auth.uid() and not p.kicked
    )
  );

revoke all on public.answer_drafts from public, anon, authenticated;
grant select on public.answer_drafts to authenticated;
grant all on public.answer_drafts to service_role;

-- ---------------------------------------------------------------------------
-- save_draft: wie submit_answer geprüft (Zeitfenster, Runde, nicht entfernt).
-- Ist schon eine Antwort abgeschickt, passiert nichts.
-- ---------------------------------------------------------------------------

create or replace function public.save_draft(
  p_game_id uuid,
  p_question_index int,
  p_round int,
  p_payload jsonb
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

  -- Sperre teilen: ein gleichzeitiger Phasenwechsel (start_phase) wartet auf diesen Entwurf
  select * into g from public.games where id = p_game_id for share;
  if g.status <> 'question' then
    perform private.fail('question_closed');
  end if;
  if g.current_index <> p_question_index or g.round <> p_round then
    perform private.fail('wrong_question');
  end if;
  if coalesce(g.public_question ->> 'type', '') in ('slide') then
    perform private.fail('no_answer_expected');
  end if;
  if g.phase_ends_at is not null and now() > g.phase_ends_at + interval '1 second' then
    perform private.fail('time_up');
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object'
    or octet_length(p_payload::text) > 8192 then
    perform private.fail('payload_invalid');
  end if;
  if p_round = 2 and g.phase_started_at is not null and pl.joined_at > g.phase_started_at then
    perform private.fail('joined_late');
  end if;

  if exists (
    select 1 from public.answers a
    where a.game_id = p_game_id and a.player_id = pl.id
      and a.question_index = p_question_index and a.round = p_round
  ) then
    return;
  end if;

  insert into public.answer_drafts (game_id, player_id, question_index, round, payload)
  values (p_game_id, pl.id, p_question_index, p_round, p_payload)
  on conflict (game_id, player_id, question_index, round)
  do update set payload = excluded.payload, updated_at = now();

  update public.players set last_seen = now() where id = pl.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- promote_drafts (Host): Entwürfe ohne abgeschickte Antwort als Antwort übernehmen.
-- p_response_ms: als Antwortzeit gilt das Zeitende (Nicht-Abschicken bringt keinen Vorteil).
-- Entfernte Spieler werden übergangen. Gibt die Anzahl übernommener Entwürfe zurück.
-- ---------------------------------------------------------------------------

create or replace function public.promote_drafts(
  p_game_id uuid,
  p_question_index int,
  p_round int,
  p_response_ms int default null
)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if not private.owns_game(p_game_id) then
    perform private.fail('forbidden');
  end if;
  if p_response_ms is not null and p_response_ms < 0 then
    perform private.fail('invalid_response_ms');
  end if;

  insert into public.answers (game_id, player_id, question_index, round, payload,
    response_ms, auto_submitted)
  select d.game_id, d.player_id, d.question_index, d.round, d.payload, p_response_ms, true
  from public.answer_drafts d
  join public.players p on p.id = d.player_id and not p.kicked
  where d.game_id = p_game_id and d.question_index = p_question_index and d.round = p_round
  on conflict (game_id, player_id, question_index, round) do nothing;
  get diagnostics v_count = row_count;

  delete from public.answer_drafts
  where game_id = p_game_id and question_index = p_question_index and round = p_round;

  return v_count;
end;
$$;

revoke all on function public.save_draft(uuid, int, int, jsonb) from public, anon, authenticated;
grant execute on function public.save_draft(uuid, int, int, jsonb) to authenticated;
revoke all on function public.promote_drafts(uuid, int, int, int)
  from public, anon, authenticated;
grant execute on function public.promote_drafts(uuid, int, int, int) to authenticated;
