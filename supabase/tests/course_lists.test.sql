-- Kurslisten (nur für die Besitzerin) und Namen tauschen im Einzelspiel mit Kursliste.

\set kt '''7a7a7a7a-0000-0000-0000-000000000001'''
\set kx '''7a7a7a7a-0000-0000-0000-000000000002'''
\set ka '''7b7b7b7b-0000-0000-0000-000000000001'''
\set kb '''7b7b7b7b-0000-0000-0000-000000000002'''
\set kc '''7b7b7b7b-0000-0000-0000-000000000003'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:kt, 'kurs@example.org', false), (:kx, 'fremd4@example.org', false),
  (:ka, null, true), (:kb, null, true), (:kc, null, true);
insert into private.teachers (user_id) values (:kt), (:kx);

-- Kurslisten
select tests.login(:kt, false);
insert into public.course_lists (name, members) values ('EF Mathe', '{"Albert E.","Carl G.","Alan T."}')
returning id as kl \gset
select tests.ok((select cardinality(members) from public.course_lists where id = :'kl') = 3,
  'Kursliste wird gespeichert');
select tests.fails('insert into public.course_lists (name) values (''  '')', '%check%',
  'Kursliste braucht einen Namen');
select tests.login(:kx, false);
select tests.ok(tests.count('select * from public.course_lists') = 0,
  'Fremde Lehrkraft sieht keine Kurslisten');
select tests.login(:ka, true);
select tests.ok(tests.count('select * from public.course_lists') = 0, 'SuS sehen keine Kurslisten');
select tests.fails('insert into public.course_lists (name) values (''Hack'')',
  '%row-level security%', 'SuS können keine Kurslisten anlegen');

-- Einzelspiel mit Kursliste
select tests.login(:kt, false);
insert into public.quizzes (title, questions)
values ('Kurs', '[{"id":"q1","type":"truefalse","correct":true}]') returning id as kq \gset
select r ->> 'game_id' as kg, r ->> 'pin' as kpin
from public.create_game(:'kq', 'single', '{"nicknameMode":"roster"}',
  '{"codes":["Albert E.","Carl G.","Alan T."]}') r \gset
select r ->> 'game_id' as kfree
from public.create_game(:'kq', 'single', '{}') r \gset

select tests.login(:ka, true);
select public.join_game(:'kpin', null, 'Carl G.') ->> 'player_id' as pa \gset
select tests.login(:kb, true);
select public.join_game(:'kpin', null, 'Albert E.') ->> 'player_id' as pb \gset

-- nur die Besitzerin
select tests.fails(format('select public.assign_roster_name(%L, %L, %L)', :'kg', :'pa', 'Albert E.'),
  'forbidden', 'SuS können keine Namen tauschen');
select tests.login(:kx, false);
select tests.fails(format('select public.assign_roster_name(%L, %L, %L)', :'kg', :'pa', 'Albert E.'),
  'forbidden', 'Fremde Lehrkraft kann keine Namen tauschen');

select tests.login(:kt, false);
select tests.fails(format('select public.assign_roster_name(%L, %L, %L)', :'kg', :'pa', 'Max'),
  'code_invalid', 'Nur Namen aus der Liste');
select tests.fails(format('select public.assign_roster_name(%L, %L, %L)', :'kfree', :'pa', 'Albert E.'),
  'not_roster', 'Nur im Spiel mit Kursliste');

-- freier Name: einfach zuweisen
select public.assign_roster_name(:'kg', :'pa', 'Alan T.') as r1 \gset
select tests.ok((:'r1'::jsonb ->> 'swapped_with') is null
  and (select nickname from public.players where id = :'pa') = 'Alan T.',
  'Freier Name wird zugewiesen');

-- vergebener Name: tauschen
select public.assign_roster_name(:'kg', :'pa', 'Albert E.') as r2 \gset
select tests.ok((:'r2'::jsonb ->> 'swapped_with') = :'pb'
  and (select nickname from public.players where id = :'pa') = 'Albert E.'
  and (select nickname from public.players where id = :'pb') = 'Alan T.',
  'Vergebener Name: beide tauschen');
select tests.ok((public.assign_roster_name(:'kg', :'pa', 'Albert E.') ->> 'nickname') = 'Albert E.',
  'Eigener Name: nichts passiert');

-- frei gewordener Name kann beim Beitritt gewählt werden
select tests.login(:kc, true);
select tests.ok((public.join_game(:'kpin', null, 'Carl G.') ->> 'nickname') = 'Carl G.',
  'Frei gewordener Name ist wieder wählbar');
