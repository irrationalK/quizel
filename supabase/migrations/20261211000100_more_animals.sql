-- Etappe 5: 16 Tiere für Zufallsnamen und Avatare (CLAUDE.md 5.4).
-- Gleiche Liste wie src/core/animals.ts.

create or replace function private.generate_nickname(p_game_id uuid, out nickname text, out avatar text)
language plpgsql
volatile
set search_path = ''
as $$
declare
  stems text[] := array['Schlau', 'Flink', 'Mutig', 'Fröhlich', 'Klug', 'Neugierig', 'Lustig',
    'Pfiffig', 'Munter', 'Heiter', 'Flott', 'Wach', 'Tapfer', 'Sonnig', 'Kühn', 'Gemütlich',
    'Fleißig', 'Ruhig'];
  -- Tier, grammatisches Geschlecht, Piktogramm
  animals text[][] := array[
    ['Fuchs', 'm', 'fox'], ['Wal', 'm', 'whale'], ['Küken', 'n', 'chick'], ['Frosch', 'm', 'frog'],
    ['Igel', 'm', 'hedgehog'], ['Eule', 'f', 'owl'], ['Panda', 'm', 'panda'], ['Katze', 'f', 'cat'],
    ['Hase', 'm', 'bunny'], ['Bär', 'm', 'bear'], ['Maus', 'f', 'mouse'], ['Pinguin', 'm', 'penguin'],
    ['Koala', 'm', 'koala'], ['Löwe', 'm', 'lion'], ['Schaf', 'n', 'sheep'], ['Otter', 'm', 'otter']];
  i int;
  a int;
  candidate text;
begin
  for attempt in 1..60 loop
    a := 1 + floor(random() * array_length(animals, 1))::int;
    i := 1 + floor(random() * array_length(stems, 1))::int;
    candidate := stems[i]
      || case animals[a][2] when 'm' then 'er' when 'f' then 'e' else 'es' end
      || ' ' || animals[a][1];
    if attempt > 40 then
      -- Ausweichen auf „Tier + Zahl“, wenn die Kombinationen knapp werden
      candidate := animals[a][1] || ' ' || (10 + floor(random() * 990))::int;
    end if;
    if not exists (
      select 1 from public.players p
      where p.game_id = p_game_id and lower(p.nickname) = lower(candidate)
    ) then
      nickname := candidate;
      avatar := animals[a][3];
      return;
    end if;
  end loop;
  perform private.fail('nickname_generation_failed');
end;
$$;
