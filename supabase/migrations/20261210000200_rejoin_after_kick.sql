-- Etappe 3: Entfernte Spieler
-- * Vor Spielbeginn entfernt: Beitritt mit neuem Namen erlaubt (alte Zeile wird ersetzt).
-- * Nach Spielbeginn entfernt: Beitritt bleibt gesperrt ('kicked').
-- * lookup_game meldet 'kicked' getrennt von 'already_joined', damit das Handy
--   einen entfernten Spieler nicht automatisch ins Spiel weiterleitet.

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
      select 1 from public.players p
      where p.game_id = g.id and p.user_id = auth.uid() and not p.kicked
    ),
    'kicked', exists (
      select 1 from public.players p
      where p.game_id = g.id and p.user_id = auth.uid() and p.kicked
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
      if g.status <> 'lobby' then
        perform private.fail('kicked');
      end if;
      -- Vor Spielbeginn entfernt (z. B. unpassender Name): alte Zeile löschen,
      -- danach normal mit neuem Namen beitreten. In der Lobby gibt es noch keine Antworten.
      delete from public.players where id = pl.id;
    else
      update public.players set last_seen = now() where id = pl.id;
      return jsonb_build_object('player_id', pl.id, 'game_id', g.id, 'nickname', pl.nickname,
        'avatar', pl.avatar, 'team_id', pl.team_id, 'rejoined', true);
    end if;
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

revoke all on function public.lookup_game(text) from public, anon, authenticated;
revoke all on function public.join_game(text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.lookup_game(text) to anon, authenticated;
grant execute on function public.join_game(text, text, text, uuid) to authenticated;
