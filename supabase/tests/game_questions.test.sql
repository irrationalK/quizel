-- Fragen-Schnappschuss je Spiel (Etappe 7 Teil E): nur die Lehrkraft liest ihn.

\set tq '''66666666-6666-6666-6666-666666666666'''
\set to '''77777777-7777-7777-7777-777777777777'''
\set sq '''cccccccc-0000-0000-0000-000000000001'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:tq, 'auswertung@example.org', false),
  (:to, 'andere@example.org', false),
  (:sq, null, true);
insert into private.teachers (user_id) values (:tq), (:to);

select tests.login(:tq, false);
insert into public.quizzes (title, questions)
values ('Schnappschuss', '[{"id":"q1","type":"truefalse","prompt":"?","correct":true}]')
returning id as quizq \gset
select r ->> 'game_id' as gameq, r ->> 'pin' as pinq
from public.create_game(:'quizq', 'single', '{}') r \gset

select tests.ok((select questions -> 0 ->> 'id' from public.game_questions where game_id = :'gameq') = 'q1',
  'Spiel erhält beim Anlegen einen Fragen-Schnappschuss');
update public.quizzes set questions = '[]' where id = :'quizq';
select tests.ok((select jsonb_array_length(questions) from public.game_questions where game_id = :'gameq') = 1,
  'Spätere Änderungen am Quiz ändern den Schnappschuss nicht');
select tests.fails(format('insert into public.game_questions (game_id, owner_id, questions) values (%L, %L, ''[]'')',
    :'gameq', :tq),
  '%permission denied%', 'Schnappschuss nicht direkt beschreibbar');
select tests.fails(format('update public.game_questions set questions = ''[]'' where game_id = %L', :'gameq'),
  '%permission denied%', 'Schnappschuss nicht änderbar');

select tests.login(:to, false);
select tests.ok(tests.count('select * from public.game_questions') = 0,
  'Fremde Lehrkraft sieht den Schnappschuss nicht');

select tests.login(:sq, true);
select public.join_game(:'pinq', 'Mira') ->> 'player_id' as pq \gset
select tests.ok(tests.count(format('select * from public.games where id = %L', :'gameq')) = 1,
  'SuS sieht das eigene Spiel');
select tests.ok(tests.count('select * from public.game_questions') = 0,
  'SuS sehen keine Fragen mit Lösungen');

select tests.login(:tq, false);
delete from public.games where id = :'gameq';
select tests.admin();
select tests.ok((select count(*) = 0 from public.game_questions where game_id = :'gameq'),
  'Löschen des Spiels löscht den Schnappschuss mit');
