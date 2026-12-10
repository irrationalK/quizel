-- Bild-Upload (Etappe 7 Teil D): nur freigeschaltete Lehrkräfte, nur im eigenen Ordner.

\set ta '''44444444-4444-4444-4444-444444444444'''
\set tb '''55555555-5555-5555-5555-555555555555'''
\set sx '''bbbbbbbb-0000-0000-0000-000000000001'''

select tests.admin();
insert into auth.users (id, email, is_anonymous) values
  (:ta, 'bilder@example.org', false),
  (:tb, 'ohne-bilder@example.org', false),
  (:sx, null, true);
insert into private.teachers (user_id, can_upload_images) values (:ta, true), (:tb, false);

select tests.ok((select public and file_size_limit = 2097152
                   and allowed_mime_types = array['image/webp', 'image/png', 'image/jpeg']
                 from storage.buckets where id = 'quiz-images'),
  'Bucket quiz-images: öffentlich, 2 MB, nur Rasterbilder');

-- Freigeschaltete Lehrkraft
select tests.login(:ta, false);
select tests.ok(public.can_upload_images(), 'Freigeschaltete Lehrkraft darf Bilder hochladen');
insert into storage.objects (bucket_id, name, metadata)
values ('quiz-images', :ta || '/bild1.webp', '{"size": 1000}'),
       ('quiz-images', :ta || '/bild2.webp', '{"size": 2500}');
select tests.ok((select count(*) = 2 and sum(size) = 3500 from public.my_images()),
  'Eigene Bilder mit Größe abrufbar');
select tests.ok(public.storage_used_bytes() = 3500, 'Belegter Speicher wird berechnet');
select tests.fails(format('insert into storage.objects (bucket_id, name) values (''quiz-images'', %L)',
    :tb || '/fremd.webp'),
  '%row-level security%', 'Hochladen in fremden Ordner verboten');
select tests.fails('insert into storage.objects (bucket_id, name) values (''quiz-images'', ''lose.webp'')',
  '%row-level security%', 'Hochladen ohne Ordner verboten');

-- Lehrkraft ohne Freischaltung
select tests.login(:tb, false);
select tests.ok(not public.can_upload_images(), 'Nicht freigeschaltete Lehrkraft darf nicht hochladen');
select tests.fails(format('insert into storage.objects (bucket_id, name) values (''quiz-images'', %L)',
    :tb || '/bild.webp'),
  '%row-level security%', 'Upload ohne Freischaltung verboten');
select tests.ok(tests.count('select * from public.my_images()') = 0, 'Sieht keine fremden Bilder');
select tests.ok(tests.count('select * from storage.objects') = 0, 'Fremde Objekte nicht lesbar');
delete from storage.objects where bucket_id = 'quiz-images';
select tests.admin();
select tests.ok((select count(*) = 2 from storage.objects), 'Fremde Bilder nicht löschbar');

-- Anonyme SuS
select tests.login(:sx, true);
select tests.ok(not public.can_upload_images(), 'SuS dürfen nicht hochladen');
select tests.fails(format('insert into storage.objects (bucket_id, name) values (''quiz-images'', %L)',
    :sx || '/bild.webp'),
  '%row-level security%', 'SuS: Upload verboten');
select tests.ok(public.storage_used_bytes() is null, 'SuS sehen den Speicherverbrauch nicht');
select tests.ok(tests.count('select * from public.my_images()') = 0, 'SuS: keine Bilderliste');

-- Löschen im eigenen Ordner
select tests.login(:ta, false);
delete from storage.objects where name = :ta || '/bild1.webp';
select tests.ok(tests.count('select * from public.my_images()') = 1, 'Eigenes Bild löschbar');

-- Selbst freischalten geht nicht
select tests.login(:tb, false);
select tests.fails('update private.teachers set can_upload_images = true', '%permission denied%',
  'Niemand kann sich selbst für Bilder freischalten');
select tests.admin();
