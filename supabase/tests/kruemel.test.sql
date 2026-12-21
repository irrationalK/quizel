-- Lernkrümel: Karten, Geräte, Hausaufgaben, Versuche und Rechte (KRUEMEL.md).

\set rt '''8a8a8a8a-0000-0000-0000-000000000001'''
\set rx '''8a8a8a8a-0000-0000-0000-000000000002'''
\set ra '''8b8b8b8b-0000-0000-0000-000000000001'''
\set rb '''8b8b8b8b-0000-0000-0000-000000000002'''
\set rc '''8b8b8b8b-0000-0000-0000-000000000003'''
\set rd '''8b8b8b8b-0000-0000-0000-000000000004'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:rt, 'kruemel@example.org', false), (:rx, 'fremd5@example.org', false),
  (:ra, null, true), (:rb, null, true), (:rc, null, true), (:rd, null, true);
insert into private.teachers (user_id) values (:rt), (:rx);

-- Kursliste und Kinder
select tests.login(:rt, false);
insert into public.course_lists (name, members) values ('7b Mathe', '{"Albert E.","Carl G.","Alan T."}')
returning id as cl \gset
select tests.ok(tests.count(format('select * from public.kruemel_sync_students(%L)', :'cl')) = 3,
  'Kinder werden aus der Kursliste angelegt');
select tests.ok((select bool_and(card_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$')
  from public.kruemel_students), 'Codes: 8 Zeichen ohne 0/O/1/I/L');
select tests.ok((select count(distinct card_code) from public.kruemel_students) = 3,
  'Codes sind verschieden');
select id as s_albert, card_code as c_albert from public.kruemel_students where name = 'Albert E.' \gset
select id as s_carl, card_code as c_carl from public.kruemel_students where name = 'Carl G.' \gset

-- erneut übernehmen: nichts doppelt, Codes bleiben
select tests.ok(tests.count(format('select * from public.kruemel_sync_students(%L)', :'cl')) = 3
  and (select card_code from public.kruemel_students where id = :'s_albert') = :'c_albert',
  'Erneutes Übernehmen ändert nichts');

-- Name entfernt → inaktiv, wieder da → aktiv (gleiche Karte)
update public.course_lists set members = '{"Albert E.","Carl G."}' where id = :'cl';
select public.kruemel_sync_students(:'cl') is not null;
select tests.ok((select not active from public.kruemel_students where name = 'Alan T.'),
  'Entfernter Name wird inaktiv');
update public.course_lists set members = '{"Albert E.","Carl G.","Alan T."}' where id = :'cl';
select public.kruemel_sync_students(:'cl') is not null;
select tests.ok((select active from public.kruemel_students where name = 'Alan T.'),
  'Zurückgekehrter Name ist wieder aktiv');

select tests.login(:rx, false);
select tests.fails(format('select public.kruemel_sync_students(%L)', :'cl'), 'forbidden',
  'Fremde Lehrkraft kann keine Kinder anlegen');
select tests.ok(tests.count('select * from public.kruemel_students') = 0,
  'Fremde Lehrkraft sieht keine Karten');
select tests.fails(format('select public.kruemel_new_card(%L)', :'s_albert'), 'forbidden',
  'Fremde Lehrkraft kann keine neue Karte ausgeben');

-- Karte einlösen
select tests.login(:ra, true);
select tests.ok(tests.count('select * from public.kruemel_students') = 0, 'SuS sehen keine Karten');
select tests.fails(format('select public.kruemel_sync_students(%L)', :'cl'), 'forbidden',
  'SuS können keine Kinder anlegen');
select tests.ok(public.kruemel_me() is null, 'Vor dem Einlösen: nicht angemeldet');
select tests.ok((public.kruemel_redeem_card('falsch') ->> 'ok')::boolean = false,
  'Falscher Code wird abgelehnt');
select tests.ok((public.kruemel_redeem_card(
  lower(substr(:'c_albert', 1, 4)) || ' - ' || substr(:'c_albert', 5)) ->> 'name') = 'Albert E.',
  'Code mit Kleinbuchstaben, Bindestrich und Leerzeichen wird angenommen');
select tests.ok((public.kruemel_me() ->> 'course') = '7b Mathe', 'Kind kennt Namen und Kurs');
select tests.login(:rb, true);
select public.kruemel_redeem_card(:'c_albert') is not null;
select tests.ok((select count(*) from public.kruemel_devices) = 0,
  'SuS sehen keine Geräte');

select tests.login(:rt, false);
select tests.fails(format('select public.kruemel_redeem_card(%L)', :'c_carl'), 'anonymous_only',
  'Lehrkraft kann keine Karte einlösen');
select tests.ok((select count(*) from public.kruemel_devices where student_id = :'s_albert') = 2,
  'Ein Kind kann mehrere Geräte haben');

-- Sperre nach 10 Fehlversuchen
select tests.login(:rc, true);
select count(*) from generate_series(1, 10) g
where (public.kruemel_redeem_card('XXXXXXXX') ->> 'ok')::boolean = false;
select tests.fails(format('select public.kruemel_redeem_card(%L)', :'c_carl'), 'too_many_attempts',
  'Nach 10 Fehlversuchen in einer Stunde gesperrt');
select tests.admin();
delete from private.kruemel_redeem_failures;
select tests.login(:rc, true);
select tests.ok((public.kruemel_redeem_card(:'c_carl') ->> 'name') = 'Carl G.',
  'Gerät gehört nach dem Einlösen zu Tom');

-- Hausaufgabe
select tests.login(:rt, false);
insert into public.quizzes (title, questions) values ('HA', '[]') returning id as rq \gset
select public.create_assignment(:'rq', :'cl', 'Brüche', 'bis Freitag', '{}',
  '[{"id":"q1","type":"truefalse","correct":true},
    {"id":"q2","type":"mc","options":[{"id":"a","correct":true},{"id":"b","correct":false}]},
    {"id":"q3","type":"poll","options":[{"id":"a"}]},
    {"id":"q4","type":"slide"}]',
  '[{"id":"q1","type":"truefalse"},{"id":"q2","type":"mc","options":[{"id":"a"},{"id":"b"}]},
    {"id":"q3","type":"poll","options":[{"id":"a"}]},{"id":"q4","type":"slide"}]',
  now() - interval '1 day', now() + interval '7 days') as ha \gset
select tests.ok((select expires_at = due_at + interval '12 months' from public.assignments
  where id = :'ha'), 'Ablauf 12 Monate nach der Frist');
select public.create_assignment(:'rq', :'cl', 'Später', null, '{}',
  '[{"id":"q1","type":"truefalse","correct":true}]', '[{"id":"q1","type":"truefalse"}]',
  now() + interval '3 days', now() + interval '10 days') as later \gset

select tests.fails(format($f$select public.create_assignment(%L, %L, 'x', null, '{}',
  '[{"type":"slide"}]', '[{"type":"slide"}]', now(), now() - interval '1 day')$f$, :'rq', :'cl'),
  'dates_invalid', 'Frist muss nach der Freigabe liegen');
select tests.fails(format($f$select public.create_assignment(%L, %L, 'x', null, '{}',
  '[{"type":"slide"}]', '[]', now(), now() + interval '1 day')$f$, :'rq', :'cl'),
  'questions_invalid', 'Öffentliche Fragen passen zu den Fragen');
select tests.fails(format('update public.assignments set public_questions = %L where id = %L',
  '[]', :'ha'), '%permission denied%', 'Fragen einer Hausaufgabe sind unveränderlich');
select tests.admin();
select tests.fails(format('update public.assignments set course_list_id = gen_random_uuid() where id = %L',
  :'ha'), 'assignment_released', 'Kurs einer freigegebenen Hausaufgabe ist unveränderlich (auch für Admins)');
select tests.login(:rt, false);

select tests.login(:rx, false);
select tests.fails(format($f$select public.create_assignment(null, %L, 'x', null, '{}',
  '[{"type":"slide"}]', '[{"type":"slide"}]', now(), now() + interval '1 day')$f$, :'cl'),
  'forbidden', 'Fremde Kursliste: keine Hausaufgabe');
select tests.ok(tests.count('select * from public.assignments') = 0,
  'Fremde Lehrkraft sieht keine Hausaufgaben');

-- SuS: nur freigegebene Hausaufgaben des eigenen Kurses, keine Lösungen
select tests.login(:ra, true);
select tests.ok(tests.count('select * from public.assignments') = 1,
  'Kind sieht nur freigegebene Hausaufgaben');
select tests.ok(tests.count('select * from public.kruemel_my_assignments()') = 1,
  'Übersicht zeigt freigegebene Hausaufgaben');
select tests.ok(tests.count('select * from public.assignment_questions') = 0,
  'Kind sieht keine Lösungen');
select tests.fails(format($f$select public.kruemel_attempt_context(%L, %L, 0)$f$, :ra, :'ha'),
  '%permission denied%', 'Kind kann den Prüf-Kontext nicht abrufen');
select tests.fails(format($f$select public.kruemel_record_attempt(%L, %L, 0, '{}', 1, null, null)$f$,
  :ra, :'ha'), '%permission denied%', 'Kind kann keine Versuche eintragen');
select tests.fails(format($f$insert into public.assignment_attempts
  (assignment_id, student_id, question_index, attempt, payload) values (%L, %L, 0, 1, '{}')$f$,
  :'ha', :'s_albert'), '%permission denied%', 'Versuche nicht direkt schreibbar');
select tests.ok(public.kruemel_save_draft(:'ha', 1, '{"selected":["b"]}'), 'Entwurf gespeichert');
select tests.fails(format($f$select public.kruemel_save_draft(%L, 0, '{}')$f$, :'later'),
  'assignment_not_found', 'Kein Entwurf vor der Freigabe');
select tests.login(:rd, true);
select tests.fails(format($f$select public.kruemel_save_draft(%L, 0, '{}')$f$, :'ha'),
  'not_signed_in', 'Ohne Karte kein Entwurf');
select tests.ok(tests.count('select * from public.assignments') = 0,
  'Ohne Karte keine Hausaufgaben');

-- Versuche über die Edge Function (service_role)
select tests.admin();
grant usage on schema tests to service_role;
grant execute on all functions in schema tests to service_role;
set role service_role;
select tests.ok((public.kruemel_attempt_context(:ra, :'ha', 1) -> 'question' -> 'options' -> 0
  ->> 'correct')::boolean, 'Edge Function bekommt die Frage mit Lösung');
select tests.fails(format($f$select public.kruemel_attempt_context(%L, %L, 0)$f$, :ra, :'later'),
  'assignment_not_found', 'Vor der Freigabe nicht prüfbar');
select tests.fails(format($f$select public.kruemel_attempt_context(%L, %L, 0)$f$, :rd, :'ha'),
  'not_signed_in', 'Gerät ohne Karte nicht prüfbar');

-- Frage 1 richtig im 1. Versuch → abgeschlossen
select tests.ok((public.kruemel_record_attempt(:ra, :'ha', 0, '{"value":true}', 1, null,
  '{"correct":true}') ->> 'closed')::boolean, 'Richtig im 1. Versuch: abgeschlossen');
select tests.fails(format($f$select public.kruemel_record_attempt(%L, %L, 0, '{}', 1, null, null)$f$,
  :ra, :'ha'), 'question_closed', 'Abgeschlossene Frage: kein weiterer Versuch');
-- Frage 2: falsch, dann teilweise → bester Versuch zählt
select tests.ok(not (public.kruemel_record_attempt(:ra, :'ha', 1, '{"selected":["b"]}', 0,
  'Achte auf …', '{"x":1}') ->> 'closed')::boolean, 'Falsch im 1. Versuch: noch offen');
select tests.ok((select reveal is null from public.assignment_attempts
  where assignment_id = :'ha' and question_index = 1 and attempt = 1),
  'Lösung erst nach Abschluss');
select tests.ok((select count(*) from public.assignment_drafts) = 0,
  'Entwurf wird mit dem Versuch gelöscht');
select tests.ok((public.kruemel_record_attempt(:ra, :'ha', 1, '{"selected":["a"]}', 0.5, null,
  '{"x":1}') ->> 'closed')::boolean, '2. Versuch schließt die Frage');
select tests.ok((select score from public.assignment_progress where assignment_id = :'ha'
  and student_id = :'s_albert') = 0.75, 'Punktzahl = Durchschnitt der besten Versuche (ohne Umfrage)');
select tests.ok((select finished_at is null from public.assignment_progress
  where assignment_id = :'ha' and student_id = :'s_albert'), 'Umfrage fehlt noch: nicht erledigt');
select tests.fails(format($f$select public.kruemel_record_attempt(%L, %L, 3, '{}', 1, null, null)$f$,
  :ra, :'ha'), 'question_invalid', 'Infofolie hat keine Antwort');
select tests.ok((public.kruemel_record_attempt(:ra, :'ha', 2, '{"selected":["a"]}', 1, null,
  null) ->> 'correctness') is null, 'Umfrage: keine Wertung');
select tests.ok((select finished_at is not null and not late from public.assignment_progress
  where assignment_id = :'ha' and student_id = :'s_albert'), 'Alles abgeschlossen: erledigt');

-- Tom: nur eine Frage, gibt nach der Frist ab
select public.kruemel_record_attempt(:rc, :'ha', 0, '{"value":false}', 0, null, null) is not null;
select tests.ok((select score from public.assignment_progress where assignment_id = :'ha'
  and student_id = :'s_carl') = 0, 'Falsch: 0 Punkte');
reset role;
update public.assignments set
  due_at = now() - interval '1 hour' where id = :'ha';
set role service_role;
select tests.ok((public.kruemel_record_attempt(:rc, :'ha', 0, '{"value":true}', 1, null,
  null) ->> 'late')::boolean, 'Nach der Frist: verspätet');

-- SuS lesen nur eigene Versuche
select tests.login(:rc, true);
select tests.ok(tests.count('select * from public.assignment_attempts') = 2
  and tests.count(format('select * from public.assignment_attempts where student_id = %L',
    :'s_albert')) = 0, 'Kind sieht nur eigene Versuche');
select tests.ok(tests.count('select * from public.assignment_progress') = 1,
  'Kind sieht nur den eigenen Stand');

-- Lehrkraft sieht alles; Freigabe nach Beginn nicht verschiebbar
select tests.login(:rt, false);
select tests.ok(tests.count(format('select * from public.assignment_attempts where assignment_id = %L',
  :'ha')) = 6, 'Lehrkraft sieht alle Versuche');
select tests.fails(format('update public.assignments set release_at = now() where id = %L', :'ha'),
  'assignment_started', 'Freigabe nach Beginn nicht verschiebbar');
update public.assignments set due_at = now() + interval '1 day' where id = :'ha';
select tests.ok((select not late from public.assignment_progress where assignment_id = :'ha'
  and student_id = :'s_albert'), 'Frist verlängert: „verspätet“ neu berechnet');

-- Neue Karte meldet alle Geräte ab
select public.kruemel_new_card(:'s_albert') as c_lena2 \gset
select tests.ok(:'c_lena2' <> :'c_albert'
  and (select count(*) from public.kruemel_devices where student_id = :'s_albert') = 0,
  'Neue Karte: neuer Code, Geräte abgemeldet');
select tests.login(:ra, true);
select tests.ok(public.kruemel_me() is null, 'Altes Gerät ist abgemeldet');
select tests.ok((public.kruemel_redeem_card(:'c_albert') ->> 'ok')::boolean = false,
  'Alte Karte gilt nicht mehr');

-- Aufräumen
select tests.admin();
update public.kruemel_devices set last_seen = now() - interval '14 months' where user_id = :rc;
update auth.users set created_at = now() - interval '30 days' where id in (:rb, :rc);
insert into public.kruemel_devices (user_id, student_id) values (:rb, :'s_carl')
  on conflict (user_id) do update set student_id = excluded.student_id;
update public.assignments set release_at = now() - interval '3 years',
  due_at = now() - interval '13 months' where id = :'later';
select private.cleanup_expired() is not null;
select tests.ok(not exists (select 1 from public.assignments where id = :'later'),
  'Hausaufgabe 12 Monate nach der Frist gelöscht');
select tests.ok(exists (select 1 from public.assignments where id = :'ha'),
  'Laufende Hausaufgabe bleibt');
select tests.ok(not exists (select 1 from auth.users where id = :rc),
  'Gerät nach 13 Monaten ohne Nutzung abgemeldet, anonymes Konto gelöscht');
select tests.ok(exists (select 1 from auth.users where id = :rb),
  'Anonymes Konto mit Lernkrümel-Gerät bleibt');
