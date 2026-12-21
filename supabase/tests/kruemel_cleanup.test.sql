-- Lernkrümel K2: Aufräumen (KRUEMEL.md 10) – Grenzen, mitgelöschte Daten, Fristverlängerung.

\set ct '''8d8d8d8d-0000-0000-0000-000000000001'''
\set ca '''8d8d8d8d-0000-0000-0000-000000000002'''
\set cb '''8d8d8d8d-0000-0000-0000-000000000003'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:ct, 'aufraeumen@example.org', false), (:ca, null, true), (:cb, null, true);
insert into private.teachers (user_id) values (:ct);

select tests.login(:ct, false);
insert into public.course_lists (name, members) values ('9c', '{"Ida","Max"}')
returning id as cl \gset
select public.kruemel_sync_students(:'cl') is not null;
select id as s_ida, card_code as c_ida from public.kruemel_students
  where name = 'Ida' and course_list_id = :'cl' \gset
select card_code as c_max from public.kruemel_students
  where name = 'Max' and course_list_id = :'cl' \gset

-- drei Hausaufgaben: Frist vor gut 12 Monaten, vor 11 Monaten, vor 13 Monaten (wird verlängert)
\set q '''[{"id":"q1","type":"truefalse","correct":true},{"id":"q2","type":"truefalse","correct":false}]'''
\set p '''[{"id":"q1","type":"truefalse"},{"id":"q2","type":"truefalse"}]'''
select public.create_assignment(null, :'cl', 'Alt', null, '{}', :q, :p,
  now() - interval '14 months', now() - interval '12 months 1 day') as old \gset
select public.create_assignment(null, :'cl', 'Jünger', null, '{}', :q, :p,
  now() - interval '12 months', now() - interval '11 months') as young \gset
select public.create_assignment(null, :'cl', 'Verlängert', null, '{}', :q, :p,
  now() - interval '14 months', now() - interval '13 months') as ext \gset
select public.update_assignment(:'ext', 'Verlängert', null,
  (select release_at from public.assignments where id = :'ext'), now() + interval '1 day');
select tests.ok((select expires_at > now() + interval '12 months'
  from public.assignments where id = :'ext'), 'Fristverlängerung verschiebt das Löschen');

-- Kinder melden sich an und bearbeiten
select tests.login(:ca, true);
select public.kruemel_redeem_card(:'c_ida') is not null;
select tests.ok(public.kruemel_save_draft(:'old', 1, '{"value":true}'), 'Entwurf (alt)');
select tests.login(:cb, true);
select public.kruemel_redeem_card(:'c_max') is not null;

select tests.admin();
grant usage on schema tests to service_role;
grant execute on all functions in schema tests to service_role;
set role service_role;
select public.kruemel_record_attempt(:ca, :'old', 0, '{"value":true}', 1, null, '{}') is not null;
select public.kruemel_record_attempt(:ca, :'young', 0, '{"value":true}', 1, null, '{}') is not null;
select public.kruemel_record_attempt(:ca, :'ext', 0, '{"value":true}', 1, null, '{}') is not null;
reset role;

-- Geräte: Nutzung frischt last_seen auf; 12 Monate bleibt, 13 Monate fällt weg
select tests.admin();
update public.kruemel_devices set last_seen = now() - interval '2 hours' where user_id = :ca;
select tests.login(:ca, true);
select public.kruemel_me() is not null;
select tests.admin();
select tests.ok((select last_seen > now() - interval '1 minute' from public.kruemel_devices
  where user_id = :ca), 'Nutzung frischt das Gerät auf');
update public.kruemel_devices set last_seen = now() - interval '12 months' where user_id = :ca;
update public.kruemel_devices set last_seen = now() - interval '13 months 1 day'
  where user_id = :cb;
update auth.users set created_at = now() - interval '30 days' where id in (:ca, :cb);

-- nur der tägliche Job darf aufräumen
select tests.login(:ct, false);
select tests.fails('select private.cleanup_expired()', '%permission denied%',
  'Lehrkraft kann das Aufräumen nicht aufrufen');
select tests.login(:ca, true);
select tests.fails('select private.cleanup_expired()', '%permission denied%',
  'Kind kann das Aufräumen nicht aufrufen');

select tests.admin();
select private.cleanup_expired() as result \gset
select tests.ok((:'result'::jsonb ->> 'assignments')::int >= 1
  and (:'result'::jsonb ->> 'kruemel_devices')::int >= 1, 'Ergebnis nennt die Anzahlen');

select tests.ok(not exists (select 1 from public.assignments where id = :'old'),
  'Hausaufgabe gut 12 Monate nach der Frist gelöscht');
select tests.ok(not exists (select 1 from public.assignment_questions where assignment_id = :'old')
  and not exists (select 1 from public.assignment_progress where assignment_id = :'old')
  and not exists (select 1 from public.assignment_attempts where assignment_id = :'old')
  and not exists (select 1 from public.assignment_drafts where assignment_id = :'old'),
  'Lösungen, Stand, Versuche und Entwürfe mitgelöscht');
select tests.ok(exists (select 1 from public.assignments where id = :'young')
  and exists (select 1 from public.assignment_attempts where assignment_id = :'young'),
  'Hausaufgabe 11 Monate nach der Frist bleibt mit Ergebnissen');
select tests.ok(exists (select 1 from public.assignments where id = :'ext'),
  'Verlängerte Hausaufgabe bleibt');
select tests.ok((select count(*) from public.kruemel_students where course_list_id = :'cl') = 2,
  'Karten der Kinder bleiben');

select tests.ok(exists (select 1 from public.kruemel_devices where user_id = :ca)
  and exists (select 1 from auth.users where id = :ca),
  'Gerät 12 Monate ohne Nutzung bleibt angemeldet');
select tests.ok(not exists (select 1 from public.kruemel_devices where user_id = :cb),
  'Gerät 13 Monate ohne Nutzung abgemeldet');
select tests.ok(not exists (select 1 from auth.users where id = :cb),
  'Anonymes Konto des abgemeldeten Geräts gelöscht');
