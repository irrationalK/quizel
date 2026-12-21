-- Lernkrümel K2: Hausaufgaben bearbeiten (KRUEMEL.md 4).

\set et '''8c8c8c8c-0000-0000-0000-000000000001'''
\set ex '''8c8c8c8c-0000-0000-0000-000000000002'''
\set ek '''8c8c8c8c-0000-0000-0000-000000000003'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:et, 'edit@example.org', false), (:ex, 'edit-fremd@example.org', false), (:ek, null, true);
insert into private.teachers (user_id) values (:et), (:ex);

select tests.login(:et, false);
insert into public.course_lists (name, members) values ('8a', '{"Ida"}') returning id as c1 \gset
insert into public.course_lists (name, members) values ('8b', '{"Max"}') returning id as c2 \gset
select public.kruemel_sync_students(:'c1') is not null;
select card_code as code from public.kruemel_students where name = 'Ida' \gset

-- geplante Hausaufgabe: alles änderbar
select public.create_assignment(null, :'c1', 'Plan', null, '{"shuffleOptions":true}',
  '[{"id":"q1","type":"truefalse","correct":true}]', '[{"id":"q1","type":"truefalse"}]',
  now() + interval '1 day', now() + interval '8 days') as plan \gset
select public.update_assignment(:'plan', ' Neu ', '  ', now() + interval '2 days',
  now() + interval '9 days', :'c2', '{"shuffleOptions":false}',
  '[{"id":"a","type":"truefalse","correct":false},{"id":"b","type":"slide"}]',
  '[{"id":"a","type":"truefalse"},{"id":"b","type":"slide"}]');
select tests.ok((select title = 'Neu' and note is null and course_list_id = :'c2'
    and question_count = 2 and settings ->> 'shuffleOptions' = 'false'
    and expires_at = due_at + interval '12 months'
  from public.assignments where id = :'plan'),
  'Vor der Freigabe: Titel, Kurs, Einstellungen, Fragen und Zeiten änderbar');
select tests.ok((select jsonb_array_length(questions) = 2 and questions -> 0 ->> 'id' = 'a'
  from public.assignment_questions where assignment_id = :'plan'),
  'Lösungs-Schnappschuss wird mit ersetzt');
select tests.fails(format($f$select public.update_assignment(%L, 'x', null, now(),
  now() + interval '1 day', null, null, '[{"type":"slide"}]', null)$f$, :'plan'),
  'questions_invalid', 'Fragen nur zusammen mit öffentlichem Teil');
select tests.fails(format($f$select public.update_assignment(%L, '', null, now(),
  now() + interval '1 day')$f$, :'plan'), 'title_invalid', 'Titel darf nicht leer sein');
select tests.fails(format($f$select public.update_assignment(%L, 'x', null, now(),
  now() - interval '1 day')$f$, :'plan'), 'dates_invalid', 'Frist nach der Freigabe');

select tests.login(:ex, false);
insert into public.course_lists (name, members) values ('fremd', '{"Zoe"}') returning id as cx \gset
select tests.fails(format($f$select public.update_assignment(%L, 'x', null, now(),
  now() + interval '1 day')$f$, :'plan'), 'forbidden', 'Fremde Lehrkraft kann nicht bearbeiten');
select tests.login(:et, false);
select tests.fails(format($f$select public.update_assignment(%L, 'x', null, now() + interval '1 day',
  now() + interval '2 days', %L)$f$, :'plan', :'cx'), 'forbidden', 'Nur eigene Kurslisten');
select tests.login(:ek, true);
select tests.fails(format($f$select public.update_assignment(%L, 'x', null, now(),
  now() + interval '1 day')$f$, :'plan'), 'forbidden', 'SuS können nicht bearbeiten');

-- freigegebene Hausaufgabe, noch niemand angefangen
select tests.login(:et, false);
select public.create_assignment(null, :'c1', 'Läuft', null, '{}',
  '[{"id":"q1","type":"truefalse","correct":true},{"id":"q2","type":"truefalse","correct":false}]',
  '[{"id":"q1","type":"truefalse"},{"id":"q2","type":"truefalse"}]',
  now() - interval '1 hour', now() + interval '7 days') as run \gset
select public.update_assignment(:'run', 'Läuft 2', 'Hinweis', now() - interval '2 hours',
  now() + interval '3 days');
select tests.ok((select title = 'Läuft 2' and note = 'Hinweis'
  from public.assignments where id = :'run'),
  'Nach der Freigabe: Titel, Hinweis, Frist und Freigabe (niemand angefangen) änderbar');
select tests.fails(format($f$select public.update_assignment(%L, 'x', null, now() - interval '1 hour',
  now() + interval '1 day', %L)$f$, :'run', :'c2'), 'assignment_released',
  'Nach der Freigabe: Kurs nicht änderbar');
select tests.fails(format($f$select public.update_assignment(%L, 'x', null, now() - interval '1 hour',
  now() + interval '1 day', null, '{"shuffleOptions":false}')$f$, :'run'), 'assignment_released',
  'Nach der Freigabe: Mischen nicht änderbar');
select tests.fails(format($f$select public.update_assignment(%L, 'x', null, now() - interval '1 hour',
  now() + interval '1 day', null, null, '[{"type":"slide"}]', '[{"type":"slide"}]')$f$, :'run'),
  'assignment_released', 'Nach der Freigabe: Fragen nicht änderbar');
select public.update_assignment(:'run', 'x', null, now() - interval '2 hours',
  now() + interval '3 days', :'c1', '{}');
select tests.ok((select title = 'x' from public.assignments where id = :'run'),
  'Unveränderter Kurs und gleiche Einstellungen sind erlaubt');

-- jemand hat angefangen: Freigabe fest, Frist beeinflusst „verspätet“
select tests.login(:ek, true);
select (public.kruemel_redeem_card(:'code') ->> 'ok')::boolean;
select tests.admin();
select public.kruemel_record_attempt(:ek, :'run', 0, '{"value":true}', 1, null, '{}') is not null;
select public.kruemel_record_attempt(:ek, :'run', 1, '{"value":false}', 1, null, '{}') is not null;
select tests.login(:et, false);
select tests.fails(format($f$select public.update_assignment(%L, 'x', null, now() - interval '3 hours',
  now() + interval '3 days')$f$, :'run'), 'assignment_started',
  'Freigabe fest, sobald jemand angefangen hat');
select public.update_assignment(:'run', 'x', null,
  (select release_at from public.assignments where id = :'run'),
  now() - interval '1 minute');
select tests.ok((select late from public.assignment_progress where assignment_id = :'run'),
  'Frist verkürzt: Abgabe gilt als verspätet');
select public.update_assignment(:'run', 'x', null,
  (select release_at from public.assignments where id = :'run'),
  now() + interval '1 day');
select tests.ok((select not late from public.assignment_progress where assignment_id = :'run'),
  'Frist verlängert: nicht mehr verspätet');
