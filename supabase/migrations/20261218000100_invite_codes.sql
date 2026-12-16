-- Registrierung von Lehrkräften mit Einladungscode.
-- Wer sich mit einem gültigen Code registriert, steht danach automatisch auf der Freigabeliste
-- private.teachers (anmelden kann man sich erst nach Bestätigung der E-Mail-Adresse).
-- Ohne bzw. mit falschem Code entsteht nur ein Konto ohne Lehrkraft-Rechte (wie bisher).
--
-- Code anlegen (im SQL-Editor; mindestens 8 Zeichen, Groß-/Kleinschreibung egal):
--   insert into private.invite_codes (code, note) values ('Mathe-Kollegium-7Q4K', 'Fachschaft');
-- Optional begrenzen: max_uses (Anzahl Registrierungen), expires_at (Ablaufdatum).
-- Code abschalten:
--   update private.invite_codes set active = false where code = 'Mathe-Kollegium-7Q4K';

create table if not exists private.invite_codes (
  code text primary key check (char_length(btrim(code)) between 8 and 64),
  note text,
  active boolean not null default true,
  max_uses int check (max_uses is null or max_uses > 0),
  uses int not null default 0,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists invite_codes_code_ci on private.invite_codes (lower(btrim(code)));

alter table private.invite_codes enable row level security;
revoke all on private.invite_codes from public, anon, authenticated;

-- Gültiger, noch nutzbarer Code?
create or replace function private.invite_code_valid(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.invite_codes c
     where lower(btrim(c.code)) = lower(btrim(coalesce(p_code, '')))
       and c.active
       and (c.max_uses is null or c.uses < c.max_uses)
       and (c.expires_at is null or c.expires_at > now())
  );
$$;

-- Für das Registrierungsformular: Code vorab prüfen (verrät nur gültig/ungültig).
create or replace function public.check_invite_code(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select char_length(btrim(coalesce(p_code, ''))) between 8 and 64
     and private.invite_code_valid(p_code);
$$;

revoke all on function public.check_invite_code(text) from public, anon, authenticated;
grant execute on function public.check_invite_code(text) to anon, authenticated;

-- Beim Anlegen eines Kontos: Code aus den Metadaten prüfen, verbrauchen und entfernen.
-- Die Freischaltung selbst folgt im AFTER-Trigger (erst dann existiert die Zeile für den
-- Fremdschlüssel). Fehler dürfen die Registrierung nie verhindern – sonst könnten auch
-- SuS (anonyme Anmeldung) nicht mehr beitreten.
create or replace function private.invite_before_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if new.is_anonymous or new.raw_user_meta_data is null
     or not (new.raw_user_meta_data ? 'invite_code') then
    return new;
  end if;
  v_code := new.raw_user_meta_data ->> 'invite_code';
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';
  begin
    update private.invite_codes c
       set uses = c.uses + 1
     where lower(btrim(c.code)) = lower(btrim(coalesce(v_code, '')))
       and c.active
       and (c.max_uses is null or c.uses < c.max_uses)
       and (c.expires_at is null or c.expires_at > now());
    if found then
      perform set_config('quizel.invited_user', new.id::text, true);
    end if;
  exception when others then
    null;
  end;
  return new;
end;
$$;

create or replace function private.invite_after_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('quizel.invited_user', true), '') = new.id::text then
    begin
      insert into private.teachers (user_id, note)
      values (new.id, coalesce(new.email, '') || ' (Einladungscode)')
      on conflict (user_id) do nothing;
    exception when others then
      null;
    end;
    perform set_config('quizel.invited_user', '', true);
  end if;
  return new;
end;
$$;

revoke all on function private.invite_before_signup() from public, anon, authenticated;
revoke all on function private.invite_after_signup() from public, anon, authenticated;

drop trigger if exists quizel_invite_before_signup on auth.users;
create trigger quizel_invite_before_signup
  before insert on auth.users
  for each row execute function private.invite_before_signup();

drop trigger if exists quizel_invite_after_signup on auth.users;
create trigger quizel_invite_after_signup
  after insert on auth.users
  for each row execute function private.invite_after_signup();
