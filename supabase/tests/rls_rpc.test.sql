-- RLS- und RPC-Tests (CLAUDE.md 12): prüft als anonyme SuS, fremde Lehrkraft und Besucher,
-- dass nur erlaubte Zugriffe möglich sind. Jede Zeile gibt „ok …“ aus oder bricht ab.

\set t1 '''11111111-1111-1111-1111-111111111111'''
\set t2 '''22222222-2222-2222-2222-222222222222'''
\set s1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set s2 '''aaaaaaaa-0000-0000-0000-000000000002'''
\set s3 '''aaaaaaaa-0000-0000-0000-000000000003'''
\set s4 '''aaaaaaaa-0000-0000-0000-000000000004'''
\set t3 '''33333333-3333-3333-3333-333333333333'''

-- ---------------------------------------------------------------------------
-- Vorbereitung: Konten
-- ---------------------------------------------------------------------------
select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:t1, 'lehrkraft1@example.org', false),
  (:t2, 'lehrkraft2@example.org', false),
  (:s1, null, true), (:s2, null, true), (:s3, null, true), (:s4, null, true),
  (:t3, 'selbst-registriert@example.org', false);
-- Freigeschaltete Lehrkräfte (t3 hat sich selbst registriert und ist NICHT freigeschaltet)
insert into private.teachers (user_id) values (:t1), (:t2);

-- ---------------------------------------------------------------------------
-- Freigabeliste
-- ---------------------------------------------------------------------------
select tests.login(:t1, false);
select tests.ok(public.is_teacher(), 'Freigeschaltete Lehrkraft wird erkannt');
select tests.fails('select * from private.teachers', '%permission denied%',
  'Freigabeliste ist nicht direkt lesbar');
select tests.login(:t3, false);
select tests.ok(not public.is_teacher(), 'Selbst registriertes Konto ist keine Lehrkraft');
select tests.fails('insert into public.quizzes (title) values (''x'')', '%row-level security%',
  'Selbst registriertes Konto kann keine Quizze anlegen');
select tests.fails('insert into private.teachers (user_id) values (auth.uid())', '%permission denied%',
  'Niemand kann sich selbst freischalten');
select tests.login(:s1, true);
select tests.ok(not public.is_teacher(), 'Anonyme SuS sind keine Lehrkraft');

-- ---------------------------------------------------------------------------
-- Quizze
-- ---------------------------------------------------------------------------
select tests.login(:t1, false);
insert into public.quizzes (title, questions)
values ('Ganzrationale Funktionen', '[{"id":"q1","type":"mc","options":[{"id":"a","correct":true}]},{"id":"q2","type":"slide"}]')
returning id as quiz1 \gset
select tests.ok(tests.count('select * from public.quizzes') = 1, 'Lehrkraft sieht eigenes Quiz');

select tests.login(:t2, false);
insert into public.quizzes (title) values ('Quiz von Lehrkraft 2') returning id as quiz2 \gset
select tests.ok(tests.count('select * from public.quizzes') = 1, 'Fremde Lehrkraft sieht nur eigene Quizze');
update public.quizzes set title = 'gekapert' where id = :'quiz1';
select tests.fails(format('insert into public.quizzes (owner_id, title) values (%L, %L)', :t1, 'x'),
  '%row-level security%', 'Fremde Lehrkraft kann kein Quiz für andere anlegen');

select tests.login(:s1, true);
select tests.ok(tests.count('select * from public.quizzes') = 0, 'SuS sehen keine Quizze (Lösungen!)');
select tests.ok(tests.count('select * from public.team_presets') = 0, 'SuS sehen keine Team-Listen');
select tests.fails('insert into public.quizzes (title) values (''hack'')', '%row-level security%',
  'Anonyme SuS können keine Quizze anlegen');
select tests.fails('insert into public.team_presets (name) values (''hack'')', '%row-level security%',
  'Anonyme SuS können keine Team-Listen anlegen');

select tests.visitor();
select tests.fails('select * from public.quizzes', '%permission denied%',
  'Besucher ohne Anmeldung: kein Zugriff auf quizzes');
select tests.fails('select * from public.games', '%permission denied%',
  'Besucher ohne Anmeldung: kein Zugriff auf games');

select tests.admin();
select tests.ok((select title from public.quizzes where id = :'quiz1') = 'Ganzrationale Funktionen',
  'Fremde Lehrkraft konnte Quiz nicht ändern');

-- ---------------------------------------------------------------------------
-- create_game
-- ---------------------------------------------------------------------------
select tests.login(:s1, true);
select tests.fails(format('select public.create_game(%L, ''single'', ''{}'')', :'quiz1'),
  'forbidden', 'SuS können kein Spiel erstellen');

select tests.login(:t2, false);
select tests.fails(format('select public.create_game(%L, ''single'', ''{}'')', :'quiz1'),
  'quiz_not_found', 'Fremdes Quiz kann nicht gestartet werden');

select tests.login(:t3, false);
select tests.fails(format('select public.create_game(%L, ''single'', ''{}'')', :'quiz1'),
  'forbidden', 'Nicht freigeschaltetes Konto kann kein Spiel erstellen');

select tests.login(:t1, false);
select tests.fails(format('select public.create_game(%L, ''solo'', ''{}'')', :'quiz1'),
  'mode_invalid', 'Ungültiger Modus wird abgelehnt');
select r ->> 'game_id' as game1, r ->> 'pin' as pin1
from public.create_game(:'quiz1', 'single', '{"defaultTimeLimit":30}') r \gset
select tests.ok(:'pin1' ~ '^[0-9]{6}$', 'PIN hat 6 Ziffern');
select tests.ok((select question_count from public.games where id = :'game1') = 2,
  'Fragenanzahl wird übernommen');
update public.games set settings = '{"defaultTimeLimit":30,"scoring":false}' where id = :'game1';
select tests.ok((select settings ->> 'scoring' from public.games where id = :'game1') = 'false',
  'Lehrkraft kann Einstellungen ihres Spiels ändern (Lobby)');
update public.games set settings = '{"defaultTimeLimit":30}' where id = :'game1';
select tests.ok(tests.count('select * from public.answers') = 0, 'Lehrkraft darf Antworten lesen');

-- ---------------------------------------------------------------------------
-- lookup_game und join_game
-- ---------------------------------------------------------------------------
select tests.visitor();
select tests.ok((public.lookup_game(:'pin1') ->> 'mode') = 'single', 'Besucher findet Spiel per PIN');
select tests.ok(public.lookup_game('000000') is null or :'pin1' = '000000', 'Unbekannte PIN → null');
select tests.ok(public.lookup_game('abc') is null, 'Ungültige PIN → null');
select tests.fails(format('select public.join_game(%L, ''Anna'')', :'pin1'), '%permission denied%',
  'Beitritt nur mit (anonymer) Anmeldung');

select tests.login(:s1, true);
select public.join_game(:'pin1', '  Anna  ') ->> 'player_id' as p1 \gset
select tests.ok((select nickname from public.players where id = :'p1') = 'Anna',
  'Spitzname wird bereinigt gespeichert');
select tests.ok((public.join_game(:'pin1', 'Egal') ->> 'rejoined')::boolean,
  'Wiedereinstieg liefert bestehenden Spieler');
select tests.ok(tests.count('select * from public.players') = 1, 'Weiterhin genau ein Spieler');

select tests.login(:s2, true);
select tests.fails(format('select public.join_game(%L, ''anna'')', :'pin1'), 'nickname_taken',
  'Spitzname eindeutig (ohne Groß-/Kleinschreibung)');
select tests.fails(format('select public.join_game(%L, ''A'')', :'pin1'), 'nickname_invalid',
  'Spitzname mindestens 2 Zeichen');
select tests.fails(format('select public.join_game(%L, ''Einsehrsehrlangername123'')', :'pin1'),
  'nickname_invalid', 'Spitzname höchstens 20 Zeichen');
select tests.fails(format('select public.join_game(%L, ''Sch3isse'')', :'pin1'), 'nickname_blocked',
  'Sperrliste greift (auch bei Leetspeak)');
select public.join_game(:'pin1', 'Ben') ->> 'player_id' as p2 \gset

select tests.login(:s3, true);
select tests.ok(tests.count('select * from public.games') = 0, 'Nicht beigetretene SuS sehen kein Spiel');

select tests.login(:s1, true);
select tests.ok(tests.count('select * from public.games') = 1, 'Beigetretene SuS sehen ihr Spiel');
select tests.ok(tests.count('select * from public.players') = 1, 'SuS sehen nur die eigene Spielerzeile');
select tests.ok(tests.count('select * from public.roster') = 0, 'SuS sehen keine Kürzel-Liste');
update public.players set score = 9999 where id = :'p1';
update public.games set status = 'finished' where id = :'game1';
select tests.fails(
  format('insert into public.answers (game_id, player_id, question_index, payload) values (%L, %L, 0, ''{}'')',
    :'game1', :'p1'),
  '%permission denied%', 'SuS können answers nicht direkt schreiben');

select tests.admin();
select tests.ok((select score from public.players where id = :'p1') = 0, 'SuS können Punkte nicht ändern');
select tests.ok((select status from public.games where id = :'game1') = 'lobby',
  'SuS können den Spielstatus nicht ändern');

-- ---------------------------------------------------------------------------
-- start_phase und submit_answer
-- ---------------------------------------------------------------------------
select tests.login(:s1, true);
select tests.fails(format('select public.submit_answer(%L, 0, 1, ''{"selected":["a"]}'')', :'game1'),
  'question_closed', 'Keine Antwort in der Lobby');
select tests.fails(format('select public.start_phase(%L, ''question'', 0, 1, 30)', :'game1'),
  'forbidden', 'SuS können keine Phase starten');

select tests.login(:t2, false);
select tests.fails(format('select public.start_phase(%L, ''question'', 0, 1, 30)', :'game1'),
  'forbidden', 'Fremde Lehrkraft kann keine Phase starten');
select tests.ok(tests.count('select * from public.games') = 0, 'Fremde Lehrkraft sieht fremde Spiele nicht');
select tests.ok(tests.count('select * from public.players') = 0, 'Fremde Lehrkraft sieht fremde Spieler nicht');

select tests.login(:t1, false);
select tests.fails(format('select public.start_phase(%L, ''question'', 5, 1, 30)', :'game1'),
  'index_invalid', 'Fragenindex außerhalb des Quiz wird abgelehnt');
select tests.fails(format('select public.start_phase(%L, ''question'', 0, 1, 30, ''{"owner_id":1}'')', :'game1'),
  'fields_invalid', 'Nur erlaubte Felder in p_fields');
select tests.ok((public.start_phase(:'game1', 'question', 0, 1, 30,
  '{"public_question":{"type":"mc","prompt":"?"}}') ->> 'phase_ends_at') is not null,
  'Phase mit Zeitlimit gestartet');
select tests.ok((select public_question ->> 'type' from public.games where id = :'game1') = 'mc',
  'Öffentliche Frage im selben Schritt gesetzt');

select tests.login(:s1, true);
select tests.fails(format('select public.submit_answer(%L, 1, 1, ''{"selected":["a"]}'')', :'game1'),
  'wrong_question', 'Antwort auf falsche Frage wird abgelehnt');
select tests.fails(format('select public.submit_answer(%L, 0, 1, ''[1,2]'')', :'game1'),
  'payload_invalid', 'Antwort muss ein Objekt sein');
select tests.fails(format('select public.submit_answer(%L, 0, 1, ''{}'', 7)', :'game1'),
  'confidence_invalid', 'Sicherheit nur 1–3');
select public.submit_answer(:'game1', 0, 1, '{"selected":["a"]}', 2) ->> 'answer_id' as a1 \gset
select tests.fails(format('select public.submit_answer(%L, 0, 1, ''{"selected":["b"]}'')', :'game1'),
  'already_answered', 'Nur eine Antwort pro Frage und Runde');
select tests.ok(tests.count('select * from public.answers') = 1, 'SuS sehen ihre eigene Antwort');

select tests.login(:s3, true);
select tests.fails(format('select public.submit_answer(%L, 0, 1, ''{}'')', :'game1'),
  'not_in_game', 'Nicht beigetretene SuS können nicht antworten');

-- Entfernen (kick) durch die Lehrkraft
select tests.login(:t1, false);
update public.players set kicked = true where id = :'p2';
select tests.login(:s2, true);
select tests.fails(format('select public.submit_answer(%L, 0, 1, ''{}'')', :'game1'),
  'kicked', 'Entfernte SuS können nicht antworten');
select tests.ok(tests.count('select * from public.games') = 0, 'Entfernte SuS sehen das Spiel nicht mehr');
select tests.fails(format('select public.join_game(%L, ''Ben2'')', :'pin1'), 'kicked',
  'Nach Spielbeginn entfernte SuS können nicht erneut beitreten');
select tests.ok((public.lookup_game(:'pin1') ->> 'kicked')::boolean
  and not (public.lookup_game(:'pin1') ->> 'already_joined')::boolean,
  'lookup_game: entfernt, nicht „schon beigetreten“');

-- Zeitfenster: 1 Sekunde Toleranz
select tests.login(:s3, true);
select public.join_game(:'pin1', 'Cleo') ->> 'player_id' as p3 \gset
select tests.admin();
update public.games set phase_ends_at = now() - interval '0.5 seconds' where id = :'game1';
select tests.login(:s3, true);
select tests.ok(public.submit_answer(:'game1', 0, 1, '{}') ? 'answer_id', 'Antwort innerhalb der Toleranz angenommen');
select tests.admin();
update public.games set phase_ends_at = now() - interval '2 seconds' where id = :'game1';
select tests.login(:s4, true);
select public.join_game(:'pin1', 'Dana') ->> 'player_id' as p4 \gset
select tests.fails(format('select public.submit_answer(%L, 0, 1, ''{}'')', :'game1'), 'time_up',
  'Antwort nach Ablauf der Zeit wird abgelehnt');

-- Infofolie: keine Antwort
select tests.login(:t1, false);
select public.start_phase(:'game1', 'question', 1, 1, null, '{"public_question":{"type":"slide"}}');
select tests.login(:s4, true);
select tests.fails(format('select public.submit_answer(%L, 1, 1, ''{}'')', :'game1'),
  'no_answer_expected', 'Infofolie nimmt keine Antworten an');

-- ---------------------------------------------------------------------------
-- apply_results
-- ---------------------------------------------------------------------------
select tests.login(:s1, true);
select tests.fails(format('select public.apply_results(%L, ''[]'')', :'game1'), 'forbidden',
  'SuS können keine Ergebnisse schreiben');

select tests.login(:t1, false);
select tests.ok(tests.count('select * from public.answers') = 2, 'Lehrkraft sieht alle Antworten ihres Spiels');
select tests.fails(format('select public.apply_results(%L, %L)', :'game1',
  json_build_array(json_build_object('answer_id', :'a1', 'correctness', 1.5, 'points', 1))),
  'results_invalid', 'correctness nur 0..1');
select tests.fails(format('select public.apply_results(%L, %L)', :'game1',
  json_build_array(json_build_object('answer_id', gen_random_uuid(), 'correctness', 1, 'points', 1))),
  'answer_not_found', 'Unbekannte Antwort wird abgelehnt');
select public.apply_results(:'game1', json_build_array(
  json_build_object('answer_id', :'a1', 'correctness', 1, 'points', 812.6, 'feedback', null))::jsonb);
select public.apply_results(:'game1', json_build_array(
  json_build_object('answer_id', :'a1', 'correctness', 1, 'points', 812.6, 'feedback', null))::jsonb);
select tests.ok((select score from public.players where id = :'p1') = 813,
  'Punkte gerundet und wiederholbar (kein Doppelzählen)');
select public.apply_results(:'game1', json_build_array(
  json_build_object('answer_id', :'a1', 'correctness', 0, 'points', -500, 'feedback', 'Vorzeichen!'))::jsonb);
select tests.ok((select score from public.players where id = :'p1') = 0, 'Gesamtpunkte nie negativ');

select tests.login(:s1, true);
select tests.ok((select feedback from public.answers where id = :'a1') = 'Vorzeichen!',
  'SuS sehen Rückmeldung zur eigenen Antwort');

-- ---------------------------------------------------------------------------
-- Teammodus: zufällige Zuteilung, Kürzel-Liste, Anonymität
-- ---------------------------------------------------------------------------
select tests.login(:t1, false);
select tests.fails(format('select public.create_game(%L, ''team'', ''{"teamAssignment":"random"}'', %L)',
  :'quiz1', '{"teams":[{"name":"Füchse"}]}'), 'teams_invalid', 'Teammodus braucht 2–8 Teams');
select r ->> 'pin' as pin2, r ->> 'game_id' as game2
from public.create_game(:'quiz1', 'team', '{"teamAssignment":"random","teamScoring":"sum"}',
  '{"teams":[{"name":"Füchse","color":"red","icon":"fox"},{"name":"Wale","color":"blue","icon":"whale"}]}') r \gset

select tests.login(:s1, true);
select public.join_game(:'pin2', 'Anna');
select tests.ok(tests.count('select * from public.teams') = 2, 'SuS sehen die Teams ihres Spiels');
select tests.login(:s2, true);
select public.join_game(:'pin2', 'Ben');
select tests.login(:s3, true);
select public.join_game(:'pin2', 'Cleo');
select tests.admin();
select tests.ok((select max(c) - min(c) from (select count(*) c from public.players p
  where p.game_id = :'game2' group by p.team_id) x) = 1 and
  (select count(distinct team_id) from public.players where game_id = :'game2') = 2,
  'Zufällige Zuteilung füllt das kleinste Team');

-- Vor Spielbeginn entfernt: neu beitreten mit anderem Namen
select tests.login(:t1, false);
update public.players set kicked = true where game_id = :'game2' and nickname = 'Cleo';
select tests.login(:s3, true);
select tests.ok((public.lookup_game(:'pin2') ->> 'kicked')::boolean
  and not (public.lookup_game(:'pin2') ->> 'already_joined')::boolean,
  'lookup_game meldet Entfernung statt „schon beigetreten“');
select tests.ok(not (public.join_game(:'pin2', 'Clea') ->> 'rejoined')::boolean,
  'In der Lobby entfernte SuS treten mit neuem Namen neu bei');
select tests.ok((public.lookup_game(:'pin2') ->> 'already_joined')::boolean
  and not (public.lookup_game(:'pin2') ->> 'kicked')::boolean,
  'Nach Neubeitritt gilt der Spieler wieder als beigetreten');
select tests.admin();
select tests.ok((select count(*) from public.players where game_id = :'game2'
  and user_id = :s3) = 1
  and (select nickname from public.players where game_id = :'game2' and user_id = :s3) = 'Clea',
  'Alte Spielerzeile wird ersetzt');

select tests.login(:t1, false);
select r ->> 'pin' as pin3
from public.create_game(:'quiz1', 'team', '{"teamAssignment":"roster"}',
  '{"teams":[{"name":"Füchse","members":["AB","CD"]},{"name":"Wale","members":["EF"]}]}') r \gset
select tests.fails(format('select public.create_game(%L, ''team'', ''{"teamAssignment":"roster"}'', %L)',
  :'quiz1', '{"teams":[{"name":"A","members":["AB"]},{"name":"B","members":["AB"]}]}'),
  'roster_invalid', 'Doppelte Kürzel werden abgelehnt');

select tests.visitor();
select tests.ok(jsonb_array_length(public.lookup_game(:'pin3') -> 'codes') = 3,
  'lookup_game liefert die Kürzel-Liste');
select tests.login(:s1, true);
select tests.fails(format('select public.join_game(%L, null, ''ZZ'')', :'pin3'), 'code_invalid',
  'Unbekanntes Kürzel wird abgelehnt');
select public.join_game(:'pin3', null, 'EF') ->> 'team_id' as team_ef \gset
select tests.ok((select t.name from public.teams t where t.id = :'team_ef') = 'Wale',
  'Kürzel landet automatisch im richtigen Team');
select tests.login(:s2, true);
select tests.fails(format('select public.join_game(%L, null, ''EF'')', :'pin3'), 'code_taken',
  'Vergebenes Kürzel kann nicht erneut gewählt werden');
select tests.visitor();
select tests.ok((select bool_or((c ->> 'taken')::boolean) from jsonb_array_elements(
  public.lookup_game(:'pin3') -> 'codes') c where c ->> 'code' = 'EF'), 'Vergebene Kürzel sind markiert');

select tests.login(:t1, false);
select tests.fails(format('select public.create_game(%L, ''single'', %L, %L)', :'quiz1',
  '{"anonymity":"full","nicknameMode":"roster"}', '{"codes":["AB"]}'), 'roster_not_allowed',
  'Volle Anonymität verbietet Kürzel-Listen');
select r ->> 'pin' as pin4
from public.create_game(:'quiz1', 'single', '{"anonymity":"full","nicknameMode":"free"}') r \gset
select tests.login(:s1, true);
select tests.ok((public.join_game(:'pin4', 'Echter Name') ->> 'nickname') <> 'Echter Name'
  and (public.join_game(:'pin4') ->> 'avatar') is not null,
  'Volle Anonymität vergibt Zufallsname mit Tier');

-- ---------------------------------------------------------------------------
-- Aufräumen
-- ---------------------------------------------------------------------------
select tests.login(:s1, true);
select tests.fails('select private.cleanup_expired()', '%permission denied%',
  'SuS können das Aufräumen nicht auslösen');
select tests.admin();
select tests.ok((select expires_at = created_at + interval '28 days' from public.games
  where id = :'game1'), 'Neue Spiele bleiben 28 Tage gespeichert');
update public.games set expires_at = now() - interval '1 day' where id = :'game1';
select tests.ok((private.cleanup_expired() ->> 'games')::int = 1, 'Abgelaufenes Spiel wird gelöscht');
select tests.ok(not exists (select 1 from public.players where game_id = :'game1'),
  'Spieler und Antworten werden mitgelöscht');

select tests.admin();
update auth.users set created_at = now() - interval '20 days' where id in (:s1, :s2);
delete from public.players where user_id = :s2;
select tests.ok((private.cleanup_expired() ->> 'anonymous_users')::int = 1,
  'Alte anonyme Konten ohne Spiel werden gelöscht');
select tests.ok(exists (select 1 from auth.users where id = :s1)
  and exists (select 1 from public.players where user_id = :s1),
  'Alte anonyme Konten mit gespeichertem Spiel bleiben samt Antworten');
select tests.ok(exists (select 1 from auth.users where id = :t1), 'Lehrkraft-Konten bleiben erhalten');
