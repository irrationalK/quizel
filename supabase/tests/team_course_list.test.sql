-- Teamspiel mit Kursliste und shuffle_teams (zufällig verteilen in der Lobby).

\set st '''7c7c7c7c-0000-0000-0000-000000000001'''
\set sx '''7c7c7c7c-0000-0000-0000-000000000002'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:st, 'mischen@example.org', false), (:sx, 'fremd5@example.org', false);
insert into auth.users (id, is_anonymous)
select ('7d7d7d7d-0000-0000-0000-00000000000' || i)::uuid, true from generate_series(1, 6) i;
insert into private.teachers (user_id) values (:st), (:sx);

select tests.login(:st, false);
insert into public.quizzes (title, questions)
values ('Mischen', '[{"id":"q1","type":"truefalse","correct":true}]') returning id as sq \gset
select tests.fails(format('select public.create_game(%L, ''team'', %L, %L)', :'sq',
  '{"teamAssignment":"manual","nicknameMode":"roster"}', '{"teams":[{"name":"A"},{"name":"B"}]}'),
  'roster_empty', 'Teamspiel mit Kursliste braucht Namen');
select r ->> 'game_id' as sg, r ->> 'pin' as spin
from public.create_game(:'sq', 'team', '{"teamAssignment":"manual","nicknameMode":"roster"}',
  '{"teams":[{"name":"A"},{"name":"B"}],"codes":["K1","K2","K3","K4","K5","K6"]}') r \gset

-- Team-Liste funktioniert weiter: Kürzel aus den Teams, codes werden ignoriert
select r ->> 'game_id' as sl
from public.create_game(:'sq', 'team', '{"teamAssignment":"roster"}',
  '{"teams":[{"name":"A","members":["AB"]},{"name":"B","members":["CD"]}],"codes":["XX"]}') r \gset
select tests.ok((select count(*) = 2 and bool_and(team_id is not null) from public.roster
  where game_id = :'sl'), 'Team-Liste: Kürzel gehören fest zu Teams');

select tests.login('7d7d7d7d-0000-0000-0000-000000000001', true);
select tests.ok(jsonb_array_length(public.lookup_game(:'spin') -> 'codes') = 6,
  'Namen der Kursliste stehen beim Beitritt zur Wahl');
select public.join_game(:'spin', null, 'K1') as j1 \gset
select tests.ok((:'j1'::jsonb ->> 'nickname') = 'K1' and (:'j1'::jsonb ->> 'team_id') is null,
  'Beitritt mit Namen aus der Kursliste, noch ohne Team');
select tests.login('7d7d7d7d-0000-0000-0000-000000000002', true);
select public.join_game(:'spin', null, 'K2');
select tests.login('7d7d7d7d-0000-0000-0000-000000000003', true);
select public.join_game(:'spin', null, 'K3');
select tests.login('7d7d7d7d-0000-0000-0000-000000000004', true);
select public.join_game(:'spin', null, 'K4');

select tests.fails(format('select public.shuffle_teams(%L)', :'sg'), 'forbidden',
  'SuS können Teams nicht mischen');
select tests.login(:sx, false);
select tests.fails(format('select public.shuffle_teams(%L)', :'sg'), 'forbidden',
  'Fremde Lehrkraft kann Teams nicht mischen');

select tests.login(:st, false);
select public.shuffle_teams(:'sg');
select tests.ok((select count(*) = 2 and min(n) = 2 and max(n) = 2 from
  (select count(*) n from public.players where game_id = :'sg' and team_id is not null
   group by team_id) x), 'Alle gleichmäßig verteilt');
select string_agg(nickname || team_id, ',' order by nickname) as vorher
from public.players where game_id = :'sg' \gset

select tests.login('7d7d7d7d-0000-0000-0000-000000000005', true);
select public.join_game(:'spin', null, 'K5');
select tests.login(:st, false);
select public.shuffle_teams(:'sg', true);
select tests.ok((select string_agg(nickname || team_id, ',' order by nickname)
  from public.players where game_id = :'sg' and nickname <> 'K5') = :'vorher',
  'Nur Nachzügler verteilt, die anderen bleiben');
select tests.ok((select team_id is not null from public.players
  where game_id = :'sg' and nickname = 'K5'), 'Nachzügler hat ein Team');

select id as sp from public.players where game_id = :'sg' and nickname = 'K1' \gset
select tests.ok((public.assign_roster_name(:'sg', :'sp', 'K2') ->> 'swapped_with') is not null,
  'Namen tauschen auch im Teamspiel mit Kursliste');
select tests.fails(format('select public.assign_roster_name(%L, %L, %L)', :'sl', :'sp', 'AB'),
  'not_roster', 'Nicht bei Zuteilung nach Team-Liste');

select public.start_phase(:'sg', 'question', 0, 1, 30);
select tests.fails(format('select public.shuffle_teams(%L)', :'sg'), 'not_in_lobby',
  'Nach dem Start wird nicht mehr gemischt');

-- Beitritt nach dem Start: automatisch ins kleinste Team (K1–K5 sind 3 : 2 verteilt)
select t.id as klein from public.teams t left join public.players p on p.team_id = t.id
where t.game_id = :'sg' group by t.id order by count(p.id) limit 1 \gset
select tests.login('7d7d7d7d-0000-0000-0000-000000000006', true);
select tests.ok((public.join_game(:'spin', null, 'K6') ->> 'team_id') = :'klein',
  'Nachzügler nach dem Start landet im kleinsten Team');
