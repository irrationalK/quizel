-- Nachbildung der Teile von Supabase, die die Migrationen brauchen (NUR für lokale Tests/CI).
-- Auf dem echten Supabase-Projekt wird diese Datei NICHT ausgeführt.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end;
$$;

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text,
  is_anonymous boolean not null default false,
  raw_user_meta_data jsonb,
  created_at timestamptz not null default now()
);
alter table auth.users add column if not exists raw_user_meta_data jsonb;

-- wie in Supabase: Werte aus den JWT-Claims der Anfrage
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;

create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb;
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;

-- Supabase-Standard: API-Rollen erhalten volle Tabellenrechte, geschützt wird über RLS
grant usage on schema public to anon, authenticated, service_role;
-- Neuere Supabase-Projekte vergeben KEINE Standardrechte auf neue Tabellen mehr
-- (nur service_role). Die Migrationen müssen Rechte deshalb ausdrücklich vergeben.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to service_role;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Test-Hilfen
-- ---------------------------------------------------------------------------

create schema if not exists tests;

-- Als angemeldete Person (Lehrkraft oder anonyme SuS) handeln
create or replace function tests.login(p_uid uuid, p_anonymous boolean)
returns void
language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object(
    'sub', p_uid, 'role', 'authenticated', 'is_anonymous', p_anonymous)::text, false);
  execute 'set role authenticated';
end;
$$;

-- Als nicht angemeldeter Besucher handeln
create or replace function tests.visitor()
returns void
language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  execute 'set role anon';
end;
$$;

-- Zurück zum Datenbank-Admin (für Vorbereitungen)
create or replace function tests.admin()
returns void
language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', false);
end;
$$;

create or replace function tests.ok(p_condition boolean, p_label text)
returns text
language plpgsql
as $$
begin
  if p_condition is not true then
    raise exception 'FEHLGESCHLAGEN: %', p_label;
  end if;
  return 'ok  ' || p_label;
end;
$$;

-- Erwartet, dass p_sql mit einer Meldung passend zu p_pattern (LIKE) scheitert
create or replace function tests.fails(p_sql text, p_pattern text, p_label text)
returns text
language plpgsql
as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like p_pattern then
      return 'ok  ' || p_label;
    end if;
    raise exception 'FEHLGESCHLAGEN: % – erwartet "%", erhalten "%"', p_label, p_pattern, sqlerrm;
  end;
  raise exception 'FEHLGESCHLAGEN: % – hätte scheitern müssen', p_label;
end;
$$;

-- Anzahl Zeilen, die eine Abfrage für die aktuelle Rolle liefert
create or replace function tests.count(p_sql text)
returns bigint
language plpgsql
as $$
declare
  n bigint;
begin
  execute 'select count(*) from (' || p_sql || ') x' into n;
  return n;
end;
$$;

grant usage on schema tests to anon, authenticated;
grant execute on all functions in schema tests to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage (vereinfacht wie in Supabase: Buckets, Objekte mit RLS, foldername)
-- ---------------------------------------------------------------------------

create schema if not exists storage;

create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid default auth.uid(),
  metadata jsonb,
  created_at timestamptz default now()
);

alter table storage.objects enable row level security;

create or replace function storage.foldername(name text)
returns text[]
language plpgsql
immutable
as $$
declare
  _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end;
$$;

grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
grant execute on all functions in schema storage to anon, authenticated, service_role;
