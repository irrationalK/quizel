-- Etappe 1: Realtime und automatisches Aufräumen (CLAUDE.md 3.2 und 4.3).

-- ---------------------------------------------------------------------------
-- Realtime: SuS und Host abonnieren games; Host zusätzlich players und answers.
-- Realtime beachtet RLS – jede Person erhält nur Zeilen, die sie lesen darf.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.games, public.players, public.answers;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Aufräumen: abgelaufene Spiele (alle abhängigen Daten per on delete cascade)
-- und anonyme Konten, die älter als 14 Tage sind.
-- ---------------------------------------------------------------------------

create or replace function private.cleanup_expired()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_games int;
  v_users int;
begin
  delete from public.games where expires_at < now();
  get diagnostics v_games = row_count;

  -- eigener Block: scheitert dieser Teil, bleiben die gelöschten Spiele trotzdem gelöscht
  begin
    delete from auth.users
    where is_anonymous and created_at < now() - interval '14 days'
      and not exists (
        select 1 from public.players p where p.user_id = auth.users.id
      );
    get diagnostics v_users = row_count;
  exception when others then
    raise warning 'Anonyme Konten konnten nicht gelöscht werden: %', sqlerrm;
    v_users := -1;
  end;

  return jsonb_build_object('games', v_games, 'anonymous_users', v_users);
end;
$$;

revoke all on function private.cleanup_expired() from public, anon, authenticated;

-- Täglicher Job über pg_cron (auf Supabase verfügbar; lokal ggf. nicht installiert)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.unschedule(jobid) from cron.job where jobname = 'quizel-cleanup';
    perform cron.schedule('quizel-cleanup', '17 3 * * *', 'select private.cleanup_expired()');
  else
    raise notice 'pg_cron nicht verfügbar – Aufräum-Job nicht eingerichtet';
  end if;
end;
$$;
