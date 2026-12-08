-- Etappe 0: Serverzeit für die Countdown-Korrektur (CLAUDE.md 3.3).
-- Alle Zeitpunkte kommen von der Datenbank, nie von den Geräten.

create or replace function public.server_now()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select now();
$$;

comment on function public.server_now() is
  'Aktuelle Serverzeit; Clients bestimmen damit ihre Uhrabweichung.';

revoke all on function public.server_now() from public;
grant execute on function public.server_now() to anon, authenticated;
