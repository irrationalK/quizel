-- Teamrunde (CLAUDE.md 6.6): Verteilung je Team nur für Mitglieder dieses Teams lesbar,
-- Beitritt während Runde 2 abgelehnt, Sicherheitsabfrage nachtragen.

\set tr '''5a5a5a5a-0000-0000-0000-000000000001'''
\set tx '''5a5a5a5a-0000-0000-0000-000000000002'''
\set ra '''5b5b5b5b-0000-0000-0000-000000000001'''
\set rb '''5b5b5b5b-0000-0000-0000-000000000002'''
\set rc '''5b5b5b5b-0000-0000-0000-000000000003'''
\set rd '''5b5b5b5b-0000-0000-0000-000000000004'''
\set re '''5b5b5b5b-0000-0000-0000-000000000005'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:tr, 'teamrunde@example.org', false), (:tx, 'fremd2@example.org', false),
  (:ra, null, true), (:rb, null, true), (:rc, null, true), (:rd, null, true), (:re, null, true);
insert into private.teachers (user_id) values (:tr), (:tx);

select tests.login(:tr, false);
insert into public.quizzes (title, questions)
values ('Teamrunde', '[{"id":"q1","type":"mc","options":[{"id":"a","correct":true}]}]')
returning id as tq \gset
select r ->> 'game_id' as tg, r ->> 'pin' as tpin
from public.create_game(:'tq', 'team', '{"teamAssignment":"choose","teamRound":true}',
  '{"teams":[{"name":"Füchse"},{"name":"Wale"}]}') r \gset
select id as fox from public.teams where game_id = :'tg' and sort = 0 \gset
select id as whale from public.teams where game_id = :'tg' and sort = 1 \gset

-- Anna und Ben bei den Füchsen, Cleo bei den Walen, Dana entfernt (Füchse)
select tests.login(:ra, true);
select public.join_game(:'tpin', 'Anna', null, :'fox') is not null as done \gset
select tests.login(:rb, true);
select public.join_game(:'tpin', 'Ben', null, :'fox') is not null as done \gset
select tests.login(:rc, true);
select public.join_game(:'tpin', 'Cleo', null, :'whale') is not null as done \gset
select tests.login(:rd, true);
select public.join_game(:'tpin', 'Dana', null, :'fox') ->> 'player_id' as dana \gset

select tests.login(:tr, false);
update public.players set kicked = true where id = :'dana';
select public.start_phase(:'tg', 'question', 0, 1, 30) is not null as done \gset

select tests.login(:ra, true);
select public.submit_answer(:'tg', 0, 1, '{"selected":["a"]}') is not null as done \gset
select tests.fails(format('select public.set_confidence(%L, 0, 1, 4)', :'tg'),
  'confidence_invalid', 'Sicherheit nur 1–3');
select public.set_confidence(:'tg', 0, 1, 1);
select tests.ok((select confidence from public.answers where game_id = :'tg') = 1,
  'Sicherheit wird zur eigenen Antwort nachgetragen');
select tests.fails(format('select public.set_confidence(%L, 0, 2, 1)', :'tg'),
  'answer_not_found', 'Sicherheit nur zu einer vorhandenen Antwort');

-- Host speichert die Verteilung je Team und startet Runde 2
select tests.login(:tr, false);
insert into public.team_round_hints (game_id, question_index, team_id, hint) values
  (:'tg', 0, :'fox', '{"members":2,"answered":1,"distinct":1,"counts":{"a":1}}'),
  (:'tg', 0, :'whale', '{"members":1,"answered":0,"distinct":0}');
select tests.ok(tests.count('select * from public.team_round_hints') = 2,
  'Lehrkraft sieht die Verteilung aller Teams');
select public.start_phase(:'tg', 'question', 0, 2, 48) is not null as done \gset

select tests.login(:ra, true);
select tests.ok(tests.count('select * from public.team_round_hints') = 1
  and (select team_id from public.team_round_hints) = :'fox',
  'Mitglied sieht nur die Verteilung des eigenen Teams');
update public.team_round_hints set hint = '{"members":99}';
delete from public.team_round_hints;
select tests.ok(tests.count('select * from public.team_round_hints where hint ->> ''members'' = ''2''') = 1,
  'SuS können die Verteilung weder ändern noch löschen');
select tests.fails(format(
  'insert into public.team_round_hints (game_id, question_index, team_id, hint) values (%L, 1, %L, %L)',
  :'tg', :'whale', '{}'), '%row-level security%', 'SuS können keine Verteilung anlegen');
select tests.ok((select confidence from public.answers where game_id = :'tg' and round = 1) = 1,
  'Sicherheit bleibt erhalten');
select public.set_confidence(:'tg', 0, 1, 2);
select tests.ok((select confidence from public.answers where game_id = :'tg' and round = 1) = 2,
  'Sicherheit auch in Runde 2 noch änderbar');
select public.submit_answer(:'tg', 0, 2, '{"selected":["a"]}') is not null as done \gset

select tests.login(:rc, true);
select tests.ok((select team_id from public.team_round_hints) = :'whale'
  and tests.count('select * from public.team_round_hints') = 1,
  'Fremdes Team: nur die eigene Verteilung sichtbar');

select tests.login(:rd, true);
select tests.ok(tests.count('select * from public.team_round_hints') = 0,
  'Entfernte Spieler sehen keine Verteilung');

-- Wechsel des Teams: dann gilt das neue Team
select tests.login(:tr, false);
update public.players set team_id = null
  where game_id = :'tg' and nickname = 'Ben';
select tests.login(:rb, true);
select tests.ok(tests.count('select * from public.team_round_hints') = 0,
  'Ohne Team keine Verteilung');

-- Fremde Lehrkraft
select tests.login(:tx, false);
select tests.ok(tests.count('select * from public.team_round_hints') = 0,
  'Fremde Lehrkraft sieht keine Verteilung');
select tests.fails(format(
  'insert into public.team_round_hints (game_id, question_index, team_id, hint) values (%L, 1, %L, %L)',
  :'tg', :'fox', '{}'), '%row-level security%', 'Fremde Lehrkraft kann keine Verteilung anlegen');

-- Eigene Lehrkraft: Team muss zum Spiel gehören
select tests.login(:tr, false);
select r ->> 'game_id' as tg2 from public.create_game(:'tq', 'team', '{}',
  '{"teams":[{"name":"A"},{"name":"B"}]}') r \gset
select tests.fails(format(
  'insert into public.team_round_hints (game_id, question_index, team_id, hint) values (%L, 0, %L, %L)',
  :'tg2', :'fox', '{}'), '%row-level security%', 'Team aus einem anderen Spiel abgelehnt');

-- Beitritt während Runde 2: erst ab der nächsten Frage dabei
select tests.login(:re, true);
select public.join_game(:'tpin', 'Emil', null, :'whale') is not null as done \gset
select tests.fails(format('select public.submit_answer(%L, 0, 2, %L)', :'tg', '{"selected":["a"]}'),
  'joined_late', 'Beitritt während Runde 2: Antwort abgelehnt');

-- Nach der Auflösung keine Änderung der Sicherheit mehr
select tests.login(:tr, false);
select public.start_phase(:'tg', 'reveal', 0, 2) is not null as done \gset
select tests.login(:ra, true);
select tests.fails(format('select public.set_confidence(%L, 0, 1, 3)', :'tg'),
  'question_closed', 'Sicherheit nach der Auflösung nicht mehr änderbar');

-- Besucher
select tests.visitor();
select tests.fails('select * from public.team_round_hints', '%permission denied%',
  'Besucher ohne Anmeldung: kein Zugriff');
