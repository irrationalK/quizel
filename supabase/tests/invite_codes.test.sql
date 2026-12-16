-- Registrierung mit Einladungscode: gültiger Code schaltet als Lehrkraft frei.

\set ia '''7c7c7c7c-0000-0000-0000-000000000001'''
\set ib '''7c7c7c7c-0000-0000-0000-000000000002'''
\set ic '''7c7c7c7c-0000-0000-0000-000000000003'''
\set id '''7c7c7c7c-0000-0000-0000-000000000004'''
\set ie '''7c7c7c7c-0000-0000-0000-000000000005'''
\set ig '''7c7c7c7c-0000-0000-0000-000000000006'''

select tests.admin();
select tests.fails('insert into private.invite_codes (code) values (''kurz'')', '%check%',
  'Einladungscode braucht mindestens 8 Zeichen');
insert into private.invite_codes (code, note, max_uses) values ('Mathe-Kollegium-7Q4K', 'Test', 2);
insert into private.invite_codes (code, active) values ('Alter-Code-1234', false);
insert into private.invite_codes (code, expires_at) values ('Abgelaufen-1234', now() - interval '1 day');

-- Vorab-Prüfung (ohne Anmeldung)
select tests.visitor();
select tests.ok(public.check_invite_code(' mathe-kollegium-7q4k '), 'Code gilt ohne Groß/klein und Leerzeichen');
select tests.ok(not public.check_invite_code('Falscher-Code-99'), 'Falscher Code ist ungültig');
select tests.ok(not public.check_invite_code('Alter-Code-1234'), 'Abgeschalteter Code ist ungültig');
select tests.ok(not public.check_invite_code('Abgelaufen-1234'), 'Abgelaufener Code ist ungültig');
select tests.ok(not public.check_invite_code(null), 'Leerer Code ist ungültig');
select tests.fails('select * from private.invite_codes', '%permission denied%',
  'Besucher können die Codes nicht lesen');

-- Registrierung (so legt Supabase Auth das Konto an)
select tests.admin();
insert into auth.users (id, email, is_anonymous, raw_user_meta_data)
  values (:ia, 'neu@example.org', false, '{"invite_code":"MATHE-KOLLEGIUM-7Q4K","x":1}');
select tests.ok(exists (select 1 from private.teachers where user_id = :ia),
  'Gültiger Code schaltet als Lehrkraft frei');
select tests.ok((select raw_user_meta_data from auth.users where id = :ia) = '{"x":1}'::jsonb,
  'Code wird aus den Metadaten entfernt');
select tests.ok((select uses from private.invite_codes where code = 'Mathe-Kollegium-7Q4K') = 1,
  'Nutzung wird gezählt');

insert into auth.users (id, email, is_anonymous, raw_user_meta_data)
  values (:ib, 'falsch@example.org', false, '{"invite_code":"Falscher-Code-99"}');
select tests.ok(not exists (select 1 from private.teachers where user_id = :ib),
  'Falscher Code: Konto ohne Freischaltung');
select tests.ok(not ((select raw_user_meta_data from auth.users where id = :ib) ? 'invite_code'),
  'Auch ein falscher Code wird nicht gespeichert');

insert into auth.users (id, email, is_anonymous) values (:ic, 'ohne@example.org', false);
select tests.ok(not exists (select 1 from private.teachers where user_id = :ic),
  'Ohne Code: Konto ohne Freischaltung');

insert into auth.users (id, email, is_anonymous, raw_user_meta_data)
  values (:id, null, true, '{"invite_code":"Mathe-Kollegium-7Q4K"}');
select tests.ok(not exists (select 1 from private.teachers where user_id = :id),
  'Anonyme Anmeldung wird nie freigeschaltet');

insert into auth.users (id, email, is_anonymous, raw_user_meta_data)
  values (:ie, 'zwei@example.org', false, '{"invite_code":"Mathe-Kollegium-7Q4K"}');
insert into auth.users (id, email, is_anonymous, raw_user_meta_data)
  values (:ig, 'drei@example.org', false, '{"invite_code":"Mathe-Kollegium-7Q4K"}');
select tests.ok(exists (select 1 from private.teachers where user_id = :ie),
  'Zweite Nutzung innerhalb von max_uses');
select tests.ok(not exists (select 1 from private.teachers where user_id = :ig),
  'Nach max_uses keine Freischaltung mehr');

select tests.login(:ia, false);
select tests.ok(public.is_teacher(), 'Neues Konto ist Lehrkraft');
select tests.login(:ib, false);
select tests.ok(not public.is_teacher(), 'Konto mit falschem Code ist keine Lehrkraft');

select tests.admin();
delete from auth.users where id in (:ia, :ib, :ic, :id, :ie, :ig);
delete from private.invite_codes;
