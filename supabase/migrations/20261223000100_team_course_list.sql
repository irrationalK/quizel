-- Teamspiel mit Kursliste: SuS wählen ihren Namen aus der Kursliste, das Team ist davon unabhängig
-- (SuS wählen, zufällig beim Beitreten oder in der Lobby zugeteilt).
-- * create_game nimmt "codes" auch im Teamspiel an (außer bei Zuteilung nach Team-Liste)
-- * assign_roster_name (Namen zuweisen/tauschen) gilt auch für das Teamspiel mit Kursliste
-- * shuffle_teams verteilt die Spieler in der Lobby zufällig und gleichmäßig auf die Teams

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
  v_team_list boolean; -- Kürzel stehen bei den Teams (Zuteilung „nach Team-Liste“)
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
  v_team_list := p_mode = 'team' and coalesce(v_settings ->> 'teamAssignment', 'choose') = 'roster';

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

      if v_team_list and jsonb_typeof(t.team -> 'members') = 'array' then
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
  end if;

  -- Kursliste: Namen ohne festes Team (Einzelspiel und Teamspiel)
  if v_nick_mode = 'roster' and not v_team_list then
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

create or replace function public.assign_roster_name(
  p_game_id uuid,
  p_player_id uuid,
  p_code text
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
  other public.players;
  v_code text := private.clean_name(p_code);
begin
  if not private.owns_game(p_game_id) then
    perform private.fail('forbidden');
  end if;
  -- Spielzeile sperren: Beitritte und Zuweisungen laufen nacheinander
  select * into g from public.games where id = p_game_id for update;
  if private.nickname_mode(g.mode, g.settings) <> 'roster'
    or (g.mode = 'team' and coalesce(g.settings ->> 'teamAssignment', 'choose') = 'roster') then
    perform private.fail('not_roster');
  end if;
  if not exists (select 1 from public.roster r where r.game_id = g.id and r.code = v_code) then
    perform private.fail('code_invalid');
  end if;
  select * into pl from public.players where id = p_player_id and game_id = g.id for update;
  if not found then
    perform private.fail('player_not_found');
  end if;
  if pl.nickname = v_code then
    return jsonb_build_object('nickname', v_code, 'swapped_with', null);
  end if;

  select * into other from public.players
  where game_id = g.id and nickname = v_code and id <> pl.id
  for update;

  if found then
    -- Tauschen: kurz einen Platzhalter setzen, weil Namen im Spiel eindeutig sind
    update public.players set nickname = '~' || left(md5(pl.id::text), 15) where id = pl.id;
    update public.players set nickname = pl.nickname where id = other.id;
    update public.players set nickname = v_code where id = pl.id;
    return jsonb_build_object('nickname', v_code, 'swapped_with', other.id);
  end if;

  update public.players set nickname = v_code where id = pl.id;
  return jsonb_build_object('nickname', v_code, 'swapped_with', null);
end;
$$;

-- ---------------------------------------------------------------------------
-- shuffle_teams: Lehrkraft verteilt in der Lobby alle Spieler zufällig auf die Teams.
-- p_only_unassigned: nur Spieler ohne Team, jeweils ins gerade kleinste Team.
-- ---------------------------------------------------------------------------

create or replace function public.shuffle_teams(
  p_game_id uuid,
  p_only_unassigned boolean default false
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  g public.games;
  v_player uuid;
begin
  if not private.owns_game(p_game_id) then
    perform private.fail('forbidden');
  end if;
  -- Spielzeile sperren: Beitritte und Zuteilung laufen nacheinander
  select * into g from public.games where id = p_game_id for update;
  if g.mode <> 'team' or g.status <> 'lobby' then
    perform private.fail('not_in_lobby');
  end if;

  if not coalesce(p_only_unassigned, false) then
    update public.players set team_id = null where game_id = g.id and not kicked;
  end if;

  for v_player in
    select p.id from public.players p
    where p.game_id = g.id and not p.kicked and p.team_id is null
    order by random()
  loop
    update public.players set team_id = (
      select t.id
      from public.teams t
      left join public.players o on o.team_id = t.id and not o.kicked
      where t.game_id = g.id
      group by t.id
      order by count(o.id), random()
      limit 1
    )
    where id = v_player;
  end loop;
end;
$$;

revoke all on function public.shuffle_teams(uuid, boolean) from public, anon, authenticated;
grant execute on function public.shuffle_teams(uuid, boolean) to authenticated;
