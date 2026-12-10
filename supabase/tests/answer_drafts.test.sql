-- Letzter Stand wird gewertet: Entwürfe speichern (wie submit_answer geprüft), nur eigene lesen,
-- Host übernimmt sie beim Schließen als Antwort (auto_submitted).

\set dt '''6a6a6a6a-0000-0000-0000-000000000001'''
\set dx '''6a6a6a6a-0000-0000-0000-000000000002'''
\set da '''6b6b6b6b-0000-0000-0000-000000000001'''
\set db '''6b6b6b6b-0000-0000-0000-000000000002'''
\set dc '''6b6b6b6b-0000-0000-0000-000000000003'''
\set dd '''6b6b6b6b-0000-0000-0000-000000000004'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:dt, 'entwurf@example.org', false), (:dx, 'fremd3@example.org', false),
  (:da, null, true), (:db, null, true), (:dc, null, true), (:dd, null, true);
insert into private.teachers (user_id) values (:dt), (:dx);

select tests.login(:dt, false);
insert into public.quizzes (title, questions)
values ('Entwürfe', '[{"id":"q1","type":"order","items":[{"id":"a"},{"id":"b"}]}]')
returning id as dq \gset
select r ->> 'game_id' as dg, r ->> 'pin' as dpin
from public.create_game(:'dq', 'single', '{}', null) r \gset

-- Anna, Ben, Cleo, Dana (Dana wird entfernt)
select tests.login(:da, true);
select public.join_game(:'dpin', 'Anna') is not null as done \gset
select tests.login(:db, true);
select public.join_game(:'dpin', 'Ben') is not null as done \gset
select tests.login(:dc, true);
select public.join_game(:'dpin', 'Cleo') is not null as done \gset
select tests.login(:dd, true);
select public.join_game(:'dpin', 'Dana') ->> 'player_id' as dana \gset

-- Vor der Frage: kein Entwurf möglich
select tests.login(:da, true);
select tests.fails(format('select public.save_draft(%L, 0, 1, %L)', :'dg', '{"order":["b","a"]}'),
  'question_closed', 'Entwurf nur während der Frage');

select tests.login(:dt, false);
select public.start_phase(:'dg', 'question', 0, 1, 30) is not null as done \gset

-- Anna speichert zweimal (der zweite Stand zählt), Ben schickt ab, Cleo nur Entwurf
select tests.login(:da, true);
select public.save_draft(:'dg', 0, 1, '{"order":["a","b"]}');
select public.save_draft(:'dg', 0, 1, '{"order":["b","a"]}');
select tests.ok(tests.count('select * from public.answer_drafts') = 1,
  'Eigener Entwurf ist lesbar (Neuladen)');
select tests.ok((select payload from public.answer_drafts) = '{"order":["b","a"]}',
  'Entwurf wird überschrieben');
select tests.fails(format('select public.save_draft(%L, 1, 1, %L)', :'dg', '{"order":[]}'),
  'wrong_question', 'Entwurf nur zur aktuellen Frage');
select tests.fails(format('select public.save_draft(%L, 0, 1, %L)', :'dg', '[1]'),
  'payload_invalid', 'Entwurf muss ein Objekt sein');
select tests.fails(format(
  'insert into public.answer_drafts (game_id, player_id, question_index, round, payload) select %L, id, 0, 1, %L from public.players where user_id = %L',
  :'dg', '{"order":["a"]}', :da), '%permission denied%', 'Entwurf nicht direkt schreibbar');

select tests.login(:db, true);
select public.save_draft(:'dg', 0, 1, '{"order":["a","b"]}');
select public.submit_answer(:'dg', 0, 1, '{"order":["b","a"]}') is not null as done \gset
select public.save_draft(:'dg', 0, 1, '{"order":["a","b"]}');
select tests.ok(tests.count('select * from public.answer_drafts where player_id in (select id from public.players where user_id = auth.uid())') = 1,
  'Nach dem Abschicken ändert ein Entwurf nichts mehr');
select tests.ok(tests.count('select * from public.answer_drafts') = 1,
  'SuS sehen nur den eigenen Entwurf');

select tests.login(:dc, true);
select public.save_draft(:'dg', 0, 1, '{"order":["a","b"]}');

select tests.login(:dd, true);
select public.save_draft(:'dg', 0, 1, '{"order":["a","b"]}');

-- Lehrkraft entfernt Dana; fremde Lehrkraft darf nichts übernehmen
select tests.login(:dt, false);
update public.players set kicked = true where id = :'dana';
select tests.login(:dd, true);
select tests.fails(format('select public.save_draft(%L, 0, 1, %L)', :'dg', '{"order":["a","b"]}'),
  'kicked', 'Entfernte speichern keine Entwürfe');

select tests.login(:dx, false);
select tests.fails(format('select public.promote_drafts(%L, 0, 1, 30000)', :'dg'),
  'forbidden', 'Fremde Lehrkraft kann keine Entwürfe übernehmen');
select tests.ok(tests.count('select * from public.answer_drafts') = 0,
  'Fremde Lehrkraft sieht keine Entwürfe');

-- Schließen und übernehmen
select tests.login(:dt, false);
select tests.ok(tests.count('select * from public.answer_drafts') = 4,
  'Lehrkraft sieht alle Entwürfe');
select public.start_phase(:'dg', 'closed', 0, 1) is not null as done \gset
select public.promote_drafts(:'dg', 0, 1, 30000) as promoted \gset
select tests.ok(:promoted = 2, 'Anna und Cleo übernommen (Ben hat abgeschickt, Dana entfernt)');
select tests.ok(tests.count('select * from public.answers where auto_submitted') = 2,
  'Übernommene Antworten sind markiert');
select tests.ok((select a.payload from public.answers a join public.players p on p.id = a.player_id
  where p.nickname = 'Anna') = '{"order":["b","a"]}', 'Letzter Stand von Anna zählt');
select tests.ok((select a.response_ms from public.answers a join public.players p on p.id = a.player_id
  where p.nickname = 'Cleo') = 30000, 'Antwortzeit = Zeitende');
select tests.ok((select not a.auto_submitted and a.payload = '{"order":["b","a"]}'
  from public.answers a join public.players p on p.id = a.player_id where p.nickname = 'Ben'),
  'Abgeschickte Antwort bleibt unverändert');
select tests.ok(tests.count('select * from public.answer_drafts') = 0, 'Entwürfe danach gelöscht');
select tests.ok(public.promote_drafts(:'dg', 0, 1, 30000) = 0, 'Zweites Übernehmen ändert nichts');

-- Nach dem Schließen keine Entwürfe mehr
select tests.login(:dc, true);
select tests.fails(format('select public.save_draft(%L, 0, 1, %L)', :'dg', '{"order":["b","a"]}'),
  'question_closed', 'Nach dem Schließen kein Entwurf mehr');
select tests.ok((select auto_submitted from public.answers) is true,
  'SuS sehen die Markierung an der eigenen Antwort');

-- Besucher
select tests.visitor();
select tests.fails('select * from public.answer_drafts', '%permission denied%',
  'Besucher ohne Anmeldung: kein Zugriff');
