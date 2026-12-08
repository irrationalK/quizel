-- Etappe 1: RPC-Funktionen (CLAUDE.md 4.2).
-- Alle Funktionen sind `security definer` und prüfen ihre Eingaben streng.
-- Fehler werden als kurze Schlüssel gemeldet (z. B. 'nickname_taken'),
-- die das Frontend in deutsche Texte übersetzt.

-- ---------------------------------------------------------------------------
-- Interne Hilfen
-- ---------------------------------------------------------------------------

create or replace function private.fail(p_key text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = p_key;
end;
$$;

-- Effektiver Spitznamen-Modus eines Spiels
create or replace function private.nickname_mode(p_mode text, p_settings jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(p_settings ->> 'anonymity', 'off') = 'full' then 'generated'
    when p_mode = 'team' and coalesce(p_settings ->> 'teamAssignment', 'choose') = 'roster' then 'roster'
    when p_settings ->> 'nicknameMode' in ('free', 'generated', 'roster') then p_settings ->> 'nicknameMode'
    else 'free'
  end;
$$;

-- Leerzeichen bereinigen
create or replace function private.clean_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
$$;

-- Enthält der Name ein Wort der Sperrliste? (einfache Leetspeak-Normalisierung)
create or replace function private.is_blocked_name(p_name text)
returns boolean
language sql
stable
set search_path = ''
as $$
  with n as (
    select regexp_replace(
      translate(lower(p_name), '013457@$', 'oieastas'),
      '[^a-zäöüß]', '', 'g'
    ) as s
  )
  select exists (
    select 1 from private.blocked_words w, n where position(w.word in n.s) > 0
  );
$$;

-- Zufallsname „freundliches Adjektiv + Tier“ (CLAUDE.md 5.4), eindeutig im Spiel
create or replace function private.generate_nickname(p_game_id uuid, out nickname text, out avatar text)
language plpgsql
volatile
set search_path = ''
as $$
declare
  stems text[] := array['Schlau', 'Flink', 'Mutig', 'Fröhlich', 'Klug', 'Neugierig', 'Lustig',
    'Pfiffig', 'Munter', 'Heiter', 'Flott', 'Wach', 'Tapfer', 'Sonnig', 'Kühn', 'Gemütlich',
    'Fleißig', 'Ruhig'];
  -- Tier, grammatisches Geschlecht, Piktogramm
  animals text[][] := array[
    ['Fuchs', 'm', 'fox'], ['Wal', 'm', 'whale'], ['Küken', 'n', 'chick'], ['Frosch', 'm', 'frog'],
    ['Igel', 'm', 'hedgehog'], ['Eule', 'f', 'owl'], ['Panda', 'm', 'panda'], ['Katze', 'f', 'cat']];
  i int;
  a int;
  candidate text;
begin
  for attempt in 1..60 loop
    a := 1 + floor(random() * array_length(animals, 1))::int;
    i := 1 + floor(random() * array_length(stems, 1))::int;
    candidate := stems[i]
      || case animals[a][2] when 'm' then 'er' when 'f' then 'e' else 'es' end
      || ' ' || animals[a][1];
    if attempt > 40 then
      -- Ausweichen auf „Tier + Zahl“, wenn die Kombinationen knapp werden
      candidate := animals[a][1] || ' ' || (10 + floor(random() * 990))::int;
    end if;
    if not exists (
      select 1 from public.players p
      where p.game_id = p_game_id and lower(p.nickname) = lower(candidate)
    ) then
      nickname := candidate;
      avatar := animals[a][3];
      return;
    end if;
  end loop;
  perform private.fail('nickname_generation_failed');
end;
$$;

-- ---------------------------------------------------------------------------
-- lookup_game(pin): Lobby-Infos für den Beitritt (alle)
-- ---------------------------------------------------------------------------

create or replace function public.lookup_game(p_pin text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g public.games;
  v_nick text;
  v_assign text;
begin
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then
    return null;
  end if;

  select * into g from public.games where pin = p_pin and status <> 'finished';
  if not found then
    return null;
  end if;

  v_nick := private.nickname_mode(g.mode, g.settings);
  v_assign := case when g.mode = 'team'
    then coalesce(g.settings ->> 'teamAssignment', 'choose') end;

  return jsonb_build_object(
    'game_id', g.id,
    'title', g.quiz_title,
    'mode', g.mode,
    'status', g.status,
    'team_assignment', v_assign,
    'nickname_mode', v_nick,
    'anonymity', coalesce(g.settings ->> 'anonymity', 'off'),
    'joinable', g.status = 'lobby' or coalesce((g.settings ->> 'allowLateJoin')::boolean, true),
    'already_joined', exists (
      select 1 from public.players p where p.game_id = g.id and p.user_id = auth.uid()
    ),
    'teams', case when g.mode = 'team' then coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color,
        'icon', t.icon) order by t.sort, t.name)
      from public.teams t where t.game_id = g.id
    ), '[]'::jsonb) end,
    'codes', case when v_nick = 'roster' then coalesce((
      select jsonb_agg(jsonb_build_object('code', r.code, 'taken', exists (
        select 1 from public.players p where p.game_id = g.id and p.nickname = r.code
      )) order by r.code)
      from public.roster r where r.game_id = g.id
    ), '[]'::jsonb) end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- join_game: Spieler anlegen oder bestehenden Spieler zurückgeben (SuS)
-- ---------------------------------------------------------------------------

create or replace function public.join_game(
  p_pin text,
  p_nickname text default null,
  p_code text default null,
  p_team_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  g public.games;
  pl public.players;
  v_nick_mode text;
  v_assign text;
  v_name text;
  v_avatar text;
  v_team uuid;
begin
  if v_uid is null then
    perform private.fail('not_authenticated');
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then
    perform private.fail('game_not_found');
  end if;

  -- Zeile sperren: Beitritte eines Spiels laufen nacheinander (Teamgrößen, Namen)
  select * into g from public.games where pin = p_pin and status <> 'finished' for update;
  if not found then
    perform private.fail('game_not_found');
  end if;

  -- Wiedereinstieg: gleiche anonyme Auth-ID
  select * into pl from public.players where game_id = g.id and user_id = v_uid;
  if found then
    if pl.kicked then
      perform private.fail('kicked');
    end if;
    update public.players set last_seen = now() where id = pl.id;
    return jsonb_build_object('player_id', pl.id, 'game_id', g.id, 'nickname', pl.nickname,
      'avatar', pl.avatar, 'team_id', pl.team_id, 'rejoined', true);
  end if;

  if g.status <> 'lobby' and not coalesce((g.settings ->> 'allowLateJoin')::boolean, true) then
    perform private.fail('game_started');
  end if;

  v_nick_mode := private.nickname_mode(g.mode, g.settings);
  v_assign := case when g.mode = 'team'
    then coalesce(g.settings ->> 'teamAssignment', 'choose') end;

  -- Name bestimmen
  if v_nick_mode = 'roster' then
    v_name := private.clean_name(p_code);
    select r.team_id into v_team from public.roster r where r.game_id = g.id and r.code = v_name;
    if not found then
      perform private.fail('code_invalid');
    end if;
    if exists (select 1 from public.players p where p.game_id = g.id and p.nickname = v_name) then
      perform private.fail('code_taken');
    end if;
  elsif v_nick_mode = 'generated' then
    select n.nickname, n.avatar into v_name, v_avatar from private.generate_nickname(g.id) n;
  else
    v_name := private.clean_name(p_nickname);
    if char_length(v_name) < 2 or char_length(v_name) > 20 or v_name ~ '[[:cntrl:]]' then
      perform private.fail('nickname_invalid');
    end if;
    if private.is_blocked_name(v_name) then
      perform private.fail('nickname_blocked');
    end if;
    if exists (
      select 1 from public.players p where p.game_id = g.id and lower(p.nickname) = lower(v_name)
    ) then
      perform private.fail('nickname_taken');
    end if;
  end if;

  -- Team bestimmen
  if g.mode = 'team' then
    if v_assign = 'choose' then
      if p_team_id is null
        or not exists (select 1 from public.teams t where t.id = p_team_id and t.game_id = g.id) then
        perform private.fail('team_invalid');
      end if;
      v_team := p_team_id;
    elsif v_assign = 'random' then
      -- dem aktuell kleinsten Team zuordnen
      select t.id into v_team
      from public.teams t
      left join public.players p on p.team_id = t.id and not p.kicked
      where t.game_id = g.id
      group by t.id, t.sort
      order by count(p.id), t.sort, random()
      limit 1;
    elsif v_assign = 'manual' then
      v_team := null;
    end if;
    -- 'roster': v_team kommt aus der Kürzel-Liste
  else
    v_team := null;
  end if;

  insert into public.players (game_id, user_id, nickname, avatar, team_id)
  values (g.id, v_uid, v_name, v_avatar, v_team)
  returning * into pl;

  return jsonb_build_object('player_id', pl.id, 'game_id', g.id, 'nickname', pl.nickname,
    'avatar', pl.avatar, 'team_id', pl.team_id, 'rejoined', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- submit_answer: Antwort abgeben (SuS), einmal pro Frage und Runde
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
-- start_phase: Status wechseln, Zeitstempel serverseitig setzen (Host)
-- p_fields (optional) setzt public_question / reveal / distribution / leaderboard
-- in derselben Änderung, damit SuS nie einen halben Zustand sehen.
-- ---------------------------------------------------------------------------

create or replace function public.start_phase(
  p_game_id uuid,
  p_status text,
  p_index int,
  p_round int,
  p_duration_s numeric default null,
  p_fields jsonb default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  g public.games;
  v_key text;
begin
  if not private.owns_game(p_game_id) then
    perform private.fail('forbidden');
  end if;

  select * into g from public.games where id = p_game_id for update;

  if g.status = 'finished' and p_status <> 'finished' then
    perform private.fail('game_finished');
  end if;
  if p_status is null
    or p_status not in ('lobby', 'question', 'closed', 'reveal', 'leaderboard', 'finished') then
    perform private.fail('status_invalid');
  end if;
  if p_index is null or p_index < -1 or p_index >= g.question_count then
    perform private.fail('index_invalid');
  end if;
  if p_status in ('question', 'closed', 'reveal') and p_index < 0 then
    perform private.fail('index_invalid');
  end if;
  if p_round is null or p_round not in (1, 2) then
    perform private.fail('round_invalid');
  end if;
  if p_duration_s is not null and (p_duration_s < 1 or p_duration_s > 3600) then
    perform private.fail('duration_invalid');
  end if;
  if p_fields is not null then
    if jsonb_typeof(p_fields) <> 'object' then
      perform private.fail('fields_invalid');
    end if;
    for v_key in select jsonb_object_keys(p_fields) loop
      if v_key not in ('public_question', 'reveal', 'distribution', 'leaderboard') then
        perform private.fail('fields_invalid');
      end if;
    end loop;
  else
    p_fields := '{}'::jsonb;
  end if;

  update public.games set
    status = p_status,
    current_index = p_index,
    round = p_round,
    phase_started_at = now(),
    phase_ends_at = case when p_duration_s is null then null
      else now() + make_interval(secs => p_duration_s::double precision) end,
    public_question = case when p_fields ? 'public_question'
      then nullif(p_fields -> 'public_question', 'null'::jsonb) else public_question end,
    reveal = case when p_fields ? 'reveal'
      then nullif(p_fields -> 'reveal', 'null'::jsonb) else reveal end,
    distribution = case when p_fields ? 'distribution'
      then nullif(p_fields -> 'distribution', 'null'::jsonb) else distribution end,
    leaderboard = case when p_fields ? 'leaderboard'
      then nullif(p_fields -> 'leaderboard', 'null'::jsonb) else leaderboard end
  where id = p_game_id
  returning * into g;

  return jsonb_build_object('status', g.status, 'current_index', g.current_index,
    'round', g.round, 'phase_started_at', g.phase_started_at, 'phase_ends_at', g.phase_ends_at);
end;
$$;

-- ---------------------------------------------------------------------------
-- apply_results: Prüfergebnisse schreiben, Punkte neu berechnen (Host)
-- p_results: [{ "answer_id": uuid, "correctness": 0..1, "points": n, "feedback": text }]
-- Spieler-/Teampunkte werden aus allen Antworten neu summiert (wiederholbar, idempotent).
-- ---------------------------------------------------------------------------

create or replace function public.apply_results(p_game_id uuid, p_results jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  g public.games;
  r record;
  n int := 0;
  v_team_scoring text;
begin
  if not private.owns_game(p_game_id) then
    perform private.fail('forbidden');
  end if;
  if p_results is null or jsonb_typeof(p_results) <> 'array' then
    perform private.fail('results_invalid');
  end if;

  select * into g from public.games where id = p_game_id for update;

  for r in
    select * from jsonb_to_recordset(p_results)
      as x(answer_id uuid, correctness numeric, points numeric, feedback text)
  loop
    if r.answer_id is null
      or r.correctness is null or r.correctness < 0 or r.correctness > 1
      or (r.points is not null and abs(r.points) > 1000000)
      or char_length(r.feedback) > 2000 then
      perform private.fail('results_invalid');
    end if;
    update public.answers
      set correctness = r.correctness, points = round(r.points), feedback = r.feedback
      where id = r.answer_id and game_id = p_game_id;
    if not found then
      perform private.fail('answer_not_found');
    end if;
    n := n + 1;
  end loop;

  -- Spielerpunkte: Summe aller Antworten, nie negativ
  update public.players p
    set score = greatest(0, coalesce(
      (select sum(a.points) from public.answers a where a.player_id = p.id), 0))
    where p.game_id = p_game_id;

  -- Teampunkte: Durchschnitt (Standard) oder Summe der aktiven Spieler
  v_team_scoring := coalesce(g.settings ->> 'teamScoring', 'avg');
  update public.teams t
    set score = coalesce((
      select case when v_team_scoring = 'sum' then sum(p.score) else round(avg(p.score)) end
      from public.players p where p.team_id = t.id and not p.kicked), 0)
    where t.game_id = p_game_id;

  return jsonb_build_object('updated', n);
end;
$$;

-- ---------------------------------------------------------------------------
-- create_game: Spiel mit eindeutiger PIN, Teams und ggf. Roster anlegen (Host)
-- p_team_setup:
--   Teammodus:   { "teams": [{ "name", "color", "icon", "members": ["AB", ...] }] }
--   Einzelmodus mit Kürzel-Liste: { "codes": ["AB", "CD", ...] }
-- ---------------------------------------------------------------------------

create or replace function public.create_game(
  p_quiz_id uuid,
  p_mode text,
  p_settings jsonb,
  p_team_setup jsonb default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  q public.quizzes;
  v_settings jsonb := coalesce(p_settings, '{}'::jsonb);
  v_setup jsonb := coalesce(p_team_setup, '{}'::jsonb);
  v_nick_mode text;
  v_game_id uuid;
  v_pin text;
  v_team_id uuid;
  t record;
  v_code text;
  v_codes int := 0;
begin
  if not private.is_teacher() then
    perform private.fail('forbidden');
  end if;

  select * into q from public.quizzes where id = p_quiz_id and owner_id = auth.uid();
  if not found then
    perform private.fail('quiz_not_found');
  end if;
  if p_mode is null or p_mode not in ('single', 'team') then
    perform private.fail('mode_invalid');
  end if;
  if jsonb_typeof(v_settings) <> 'object' or jsonb_typeof(v_setup) <> 'object' then
    perform private.fail('settings_invalid');
  end if;
  if coalesce(v_settings ->> 'anonymity', 'off') = 'full'
    and (v_settings ->> 'nicknameMode' = 'roster' or v_settings ->> 'teamAssignment' = 'roster') then
    perform private.fail('roster_not_allowed');
  end if;

  v_nick_mode := private.nickname_mode(p_mode, v_settings);

  -- Spiel mit freier PIN anlegen (eindeutiger Index schützt vor Kollisionen)
  for attempt in 1..30 loop
    v_pin := lpad(floor(random() * 1000000)::int::text, 6, '0');
    begin
      insert into public.games (owner_id, quiz_id, quiz_title, pin, mode, settings, status,
        question_count)
      values (auth.uid(), q.id, q.title, v_pin, p_mode, v_settings, 'lobby',
        jsonb_array_length(q.questions))
      returning id into v_game_id;
      exit;
    exception when unique_violation then
      v_game_id := null;
    end;
  end loop;
  if v_game_id is null then
    perform private.fail('pin_generation_failed');
  end if;

  if p_mode = 'team' then
    if jsonb_typeof(v_setup -> 'teams') <> 'array'
      or jsonb_array_length(v_setup -> 'teams') not between 2 and 8 then
      perform private.fail('teams_invalid');
    end if;
    for t in
      select value as team, ordinality - 1 as idx
      from jsonb_array_elements(v_setup -> 'teams') with ordinality
    loop
      if char_length(private.clean_name(t.team ->> 'name')) not between 1 and 30
        or char_length(t.team ->> 'color') > 40 or char_length(t.team ->> 'icon') > 40 then
        perform private.fail('teams_invalid');
      end if;
      insert into public.teams (game_id, name, color, icon, sort)
      values (v_game_id, private.clean_name(t.team ->> 'name'), t.team ->> 'color',
        t.team ->> 'icon', t.idx)
      returning id into v_team_id;

      if v_nick_mode = 'roster' and jsonb_typeof(t.team -> 'members') = 'array' then
        for v_code in select private.clean_name(m) from jsonb_array_elements_text(t.team -> 'members') m
        loop
          if char_length(v_code) not between 1 and 20 then
            perform private.fail('roster_invalid');
          end if;
          insert into public.roster (game_id, code, team_id) values (v_game_id, v_code, v_team_id);
          v_codes := v_codes + 1;
        end loop;
      end if;
    end loop;
  elsif v_nick_mode = 'roster' then
    if jsonb_typeof(v_setup -> 'codes') = 'array' then
      for v_code in select private.clean_name(c) from jsonb_array_elements_text(v_setup -> 'codes') c
      loop
        if char_length(v_code) not between 1 and 20 then
          perform private.fail('roster_invalid');
        end if;
        insert into public.roster (game_id, code) values (v_game_id, v_code);
        v_codes := v_codes + 1;
      end loop;
    end if;
  end if;

  if v_nick_mode = 'roster' and v_codes = 0 then
    perform private.fail('roster_empty');
  end if;

  return jsonb_build_object('game_id', v_game_id, 'pin', v_pin);
exception
  when unique_violation then
    -- doppelte Kürzel in der Liste
    perform private.fail('roster_invalid');
end;
$$;

-- ---------------------------------------------------------------------------
-- Rechte
-- ---------------------------------------------------------------------------

revoke all on function private.fail(text) from public;
revoke all on function private.nickname_mode(text, jsonb) from public;
revoke all on function private.clean_name(text) from public;
revoke all on function private.is_blocked_name(text) from public;
revoke all on function private.generate_nickname(uuid) from public;

revoke all on function public.lookup_game(text) from public, anon, authenticated;
revoke all on function public.join_game(text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.submit_answer(uuid, int, int, jsonb, int)
  from public, anon, authenticated;
revoke all on function public.start_phase(uuid, text, int, int, numeric, jsonb)
  from public, anon, authenticated;
revoke all on function public.apply_results(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.create_game(uuid, text, jsonb, jsonb)
  from public, anon, authenticated;

grant execute on function public.lookup_game(text) to anon, authenticated;
grant execute on function public.join_game(text, text, text, uuid) to authenticated;
grant execute on function public.submit_answer(uuid, int, int, jsonb, int) to authenticated;
grant execute on function public.start_phase(uuid, text, int, int, numeric, jsonb) to authenticated;
grant execute on function public.apply_results(uuid, jsonb) to authenticated;
grant execute on function public.create_game(uuid, text, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Sperrliste (einfach; Lehrkraft kann außerdem umbenennen/entfernen)
-- ---------------------------------------------------------------------------

insert into private.blocked_words (word) values
  ('arsch'), ('fick'), ('fotze'), ('hure'), ('nutte'), ('wichser'), ('spast'), ('schlampe'),
  ('hurensohn'), ('missgeburt'), ('schwuchtel'), ('nazi'), ('hitler'), ('neger'), ('nigger'),
  ('kanake'), ('behindert'), ('penis'), ('vagina'), ('porno'), ('fuck'), ('shit'), ('bitch'),
  ('cunt'), ('pussy'), ('scheiss'), ('scheiß'), ('kacke'), ('pisser'), ('wixxer'),
  ('wixer'), ('mongo'), ('opfer'), ('titten'), ('sex')
on conflict do nothing;
