-- Ordner in der Quiz-Bibliothek: nur für die Besitzerin, keine Kreise, höchstens 5 Ebenen,
-- beim Löschen wandert der Inhalt eine Ebene nach oben.

\set tf '''88888888-8888-8888-8888-888888888888'''
\set tg '''99999999-9999-9999-9999-999999999999'''
\set sf '''dddddddd-0000-0000-0000-000000000001'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:tf, 'ordner@example.org', false),
  (:tg, 'fremd@example.org', false),
  (:sf, null, true);
insert into private.teachers (user_id) values (:tf), (:tg);

select tests.login(:tf, false);
insert into public.quiz_folders (name) values ('  EF  ') returning id as ef \gset
select tests.ok((select name from public.quiz_folders where id = :'ef') = 'EF',
  'Ordnername wird getrimmt');
insert into public.quiz_folders (name, parent_id) values ('Funktionen', :'ef') returning id as fn \gset
insert into public.quiz_folders (name, parent_id) values ('Symmetrie', :'fn') returning id as sy \gset
insert into public.quizzes (title, folder_id) values ('Im Ordner', :'sy') returning id as q1 \gset
insert into public.quizzes (title, folder_id) values ('In Funktionen', :'fn') returning id as q2 \gset

select tests.fails(format('insert into public.quiz_folders (name, parent_id) values (%L, %L)', 'funktionen', :'ef'),
  '%quiz_folders_unique_name%', 'Gleicher Name im selben Ordner abgelehnt');
insert into public.quiz_folders (name, parent_id) values ('Funktionen', :'sy') returning id as sy2 \gset
select tests.ok(:'sy2' is not null, 'Gleicher Name in anderem Ordner erlaubt');
select tests.fails(format('update public.quiz_folders set parent_id = %L where id = %L', :'sy', :'ef'),
  '%folder_cycle%', 'Ordner nicht in eigenen Unterordner verschiebbar');
select tests.fails(format('update public.quiz_folders set parent_id = %L where id = %L', :'ef', :'ef'),
  '%', 'Ordner nicht in sich selbst verschiebbar');

-- Tiefe: EF/Funktionen/Symmetrie/Funktionen = 4 Ebenen; eine fünfte geht, eine sechste nicht
insert into public.quiz_folders (name, parent_id) values ('Ebene 5', :'sy2') returning id as l5 \gset
select tests.fails(format('insert into public.quiz_folders (name, parent_id) values (%L, %L)', 'Ebene 6', :'l5'),
  '%folder_depth%', 'Höchstens 5 Ebenen');
insert into public.quiz_folders (name) values ('Q1') returning id as q1f \gset
insert into public.quiz_folders (name, parent_id) values ('Unter Q1', :'q1f') returning id as uq \gset
select tests.fails(format('update public.quiz_folders set parent_id = %L where id = %L', :'sy2', :'q1f'),
  '%folder_depth%', 'Verschieben eines Teilbaums prüft die Tiefe');
delete from public.quiz_folders where id = :'l5';

-- Fremde Lehrkraft
select tests.login(:tg, false);
select tests.ok(tests.count('select * from public.quiz_folders') = 0,
  'Fremde Lehrkraft sieht keine Ordner');
insert into public.quizzes (title) values ('Fremd') returning id as qg \gset
select tests.fails(format('update public.quizzes set folder_id = %L where id = %L', :'ef', :'qg'),
  '%folder_not_found%', 'Quiz nicht in fremden Ordner legbar');
select tests.fails(format('insert into public.quiz_folders (name, parent_id) values (%L, %L)', 'X', :'ef'),
  '%folder_not_found%', 'Kein Unterordner in fremdem Ordner');

-- SuS
select tests.login(:sf, true);
select tests.ok(tests.count('select * from public.quiz_folders') = 0, 'SuS sehen keine Ordner');
select tests.fails('insert into public.quiz_folders (name) values (''Hack'')',
  '%row-level security%', 'SuS können keine Ordner anlegen');

-- Löschen: Inhalt wandert eine Ebene nach oben, gleichnamige Unterordner bekommen einen Zusatz
select tests.login(:tf, false);
insert into public.quiz_folders (name, parent_id) values ('Symmetrie', :'ef') returning id as sy_ef \gset
delete from public.quiz_folders where id = :'fn';
select tests.ok((select folder_id from public.quizzes where id = :'q2') = :'ef',
  'Quizze des gelöschten Ordners liegen im übergeordneten Ordner');
select tests.ok((select parent_id from public.quiz_folders where id = :'sy') = :'ef',
  'Unterordner wandern eine Ebene nach oben');
select tests.ok((select name from public.quiz_folders where id = :'sy') = 'Symmetrie (2)',
  'Gleichnamiger Unterordner wird umbenannt');
select tests.ok((select folder_id from public.quizzes where id = :'q1') = :'sy',
  'Quizze in Unterordnern bleiben, wo sie sind');
delete from public.quiz_folders where id = :'ef';
select tests.ok((select parent_id from public.quiz_folders where id = :'sy') is null,
  'Löschen eines Ordners der obersten Ebene: Inhalt liegt danach direkt in der Bibliothek');
select tests.ok(tests.count(format('select * from public.quizzes where id in (%L, %L)', :'q1', :'q2')) = 2,
  'Beim Löschen von Ordnern geht kein Quiz verloren');

-- Konto löschen: Ordner und Quizze verschwinden ohne Fehler
select tests.admin();
delete from auth.users where id = :tf;
select tests.ok((select count(*) from public.quiz_folders where owner_id = :tf) = 0,
  'Ordner werden mit dem Konto gelöscht');
