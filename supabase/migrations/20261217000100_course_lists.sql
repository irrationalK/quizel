-- Kurslisten: Namen bzw. Kürzel eines Kurses für das Einzelspiel ("Namen aus Kursliste").
-- Nur für die Besitzerin/den Besitzer lesbar, wie die Team-Listen.
-- Dazu: Lehrkraft weist einem Spieler im Einzelspiel mit Kursliste einen anderen Namen der Liste
-- zu; ist der Name schon vergeben, tauschen die beiden Spieler ihre Namen.

create table public.course_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  members text[] not null default '{}' check (cardinality(members) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index course_lists_owner_idx on public.course_lists (owner_id);

create trigger course_lists_updated_at
  before update on public.course_lists
  for each row execute function private.set_updated_at();

alter table public.course_lists enable row level security;

create policy course_lists_owner_all on public.course_lists
  for all to authenticated
  using (private.is_teacher() and owner_id = auth.uid())
  with check (private.is_teacher() and owner_id = auth.uid());

revoke all on public.course_lists from public, anon, authenticated;
grant select, insert, update, delete on public.course_lists to authenticated;
grant all on public.course_lists to service_role;

-- ---------------------------------------------------------------------------
-- assign_roster_name: Namen aus der Liste zuweisen bzw. tauschen (nur Einzelspiel)
-- Rückgabe: { nickname, swapped_with } – swapped_with = Spieler-ID des Tauschpartners oder null
-- ---------------------------------------------------------------------------

create or replace function public.assign_roster_name(
  p_game_id uuid,
  p_player_id uuid,
  p_code text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  g public.games;
  pl public.players;
  other public.players;
  v_code text := private.clean_name(p_code);
begin
  if not private.owns_game(p_game_id) then
    perform private.fail('forbidden');
  end if;
  -- Spielzeile sperren: Beitritte und Zuweisungen laufen nacheinander
  select * into g from public.games where id = p_game_id for update;
  if g.mode <> 'single' or private.nickname_mode(g.mode, g.settings) <> 'roster' then
    perform private.fail('not_roster');
  end if;
  if not exists (select 1 from public.roster r where r.game_id = g.id and r.code = v_code) then
    perform private.fail('code_invalid');
  end if;
  select * into pl from public.players where id = p_player_id and game_id = g.id for update;
  if not found then
    perform private.fail('player_not_found');
  end if;
  if pl.nickname = v_code then
    return jsonb_build_object('nickname', v_code, 'swapped_with', null);
  end if;

  select * into other from public.players
  where game_id = g.id and nickname = v_code and id <> pl.id
  for update;

  if found then
    -- Tauschen: kurz einen Platzhalter setzen, weil Namen im Spiel eindeutig sind
    update public.players set nickname = '~' || left(md5(pl.id::text), 15) where id = pl.id;
    update public.players set nickname = pl.nickname where id = other.id;
    update public.players set nickname = v_code where id = pl.id;
    return jsonb_build_object('nickname', v_code, 'swapped_with', other.id);
  end if;

  update public.players set nickname = v_code where id = pl.id;
  return jsonb_build_object('nickname', v_code, 'swapped_with', null);
end;
$$;

revoke all on function public.assign_roster_name(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.assign_roster_name(uuid, uuid, text) to authenticated;
