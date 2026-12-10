-- Ordner in der Quiz-Bibliothek (Ordner und Unterordner, nur für die Besitzerin).
-- Löschen eines Ordners: Quizze und Unterordner wandern eine Ebene nach oben.

create table public.quiz_folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id uuid references public.quiz_folders (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is distinct from id)
);

create index quiz_folders_owner_idx on public.quiz_folders (owner_id);
create index quiz_folders_parent_idx on public.quiz_folders (parent_id);

-- Namen innerhalb eines Ordners eindeutig (Groß-/Kleinschreibung egal)
create unique index quiz_folders_unique_name on public.quiz_folders (
  owner_id,
  coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid),
  lower(btrim(name))
);

create trigger quiz_folders_updated_at
  before update on public.quiz_folders
  for each row execute function private.set_updated_at();

alter table public.quizzes
  add column folder_id uuid references public.quiz_folders (id) on delete set null;
create index quizzes_folder_idx on public.quizzes (folder_id);

-- Zeilenrechte wie bei den Quizzen
alter table public.quiz_folders enable row level security;

create policy quiz_folders_owner_all on public.quiz_folders
  for all to authenticated
  using (private.is_teacher() and owner_id = auth.uid())
  with check (private.is_teacher() and owner_id = auth.uid());

revoke all on public.quiz_folders from public, anon, authenticated;
grant select, insert, update, delete on public.quiz_folders to authenticated;
grant all on public.quiz_folders to service_role;

-- ---------------------------------------------------------------------------
-- Regeln: gleiche Besitzerin, keine Kreise, höchstens 5 Ebenen
-- ---------------------------------------------------------------------------

create or replace function private.check_quiz_folder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ancestor uuid;
  parent_depth int := 0;
  height int;
begin
  new.name := btrim(new.name);
  if new.parent_id is null then
    return new;
  end if;
  if not exists (
    select 1 from public.quiz_folders f where f.id = new.parent_id and f.owner_id = new.owner_id
  ) then
    raise exception 'folder_not_found' using errcode = 'P0001';
  end if;

  -- Vorfahren des Zielordners ablaufen: der Ordner selbst darf nicht darunter sein
  ancestor := new.parent_id;
  while ancestor is not null loop
    if ancestor = new.id then
      raise exception 'folder_cycle' using errcode = 'P0001';
    end if;
    parent_depth := parent_depth + 1;
    if parent_depth > 50 then
      raise exception 'folder_cycle' using errcode = 'P0001';
    end if;
    select f.parent_id into ancestor from public.quiz_folders f where f.id = ancestor;
  end loop;

  -- Höhe des verschobenen Teilbaums (1 = keine Unterordner)
  with recursive sub as (
    select f.id, 1 as lvl from public.quiz_folders f where f.parent_id = new.id
    union all
    select f.id, sub.lvl + 1 from public.quiz_folders f join sub on f.parent_id = sub.id
    where sub.lvl < 50
  )
  select coalesce(max(lvl), 0) + 1 into height from sub;

  if parent_depth + height > 5 then
    raise exception 'folder_depth' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger quiz_folders_check
  before insert or update of parent_id, name on public.quiz_folders
  for each row execute function private.check_quiz_folder();

-- Quiz nur in eigene Ordner legen
create or replace function private.check_quiz_folder_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.folder_id is not null and not exists (
    select 1 from public.quiz_folders f where f.id = new.folder_id and f.owner_id = new.owner_id
  ) then
    raise exception 'folder_not_found' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger quizzes_folder_check
  before insert or update of folder_id on public.quizzes
  for each row execute function private.check_quiz_folder_owner();

-- Beim Löschen: Inhalt eine Ebene nach oben; gleichnamige Unterordner bekommen einen Zusatz
create or replace function private.lift_quiz_folder_contents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  child record;
  candidate text;
  n int;
begin
  -- Konto wird gelöscht (Kaskade): nichts verschieben
  if not exists (select 1 from auth.users u where u.id = old.owner_id) then
    return old;
  end if;
  update public.quizzes set folder_id = old.parent_id where folder_id = old.id;
  for child in select f.id, f.name from public.quiz_folders f where f.parent_id = old.id loop
    candidate := child.name;
    n := 1;
    while exists (
      select 1 from public.quiz_folders f
      where f.owner_id = old.owner_id
        and f.parent_id is not distinct from old.parent_id
        and lower(f.name) = lower(candidate)
    ) loop
      n := n + 1;
      candidate := left(child.name, 74) || ' (' || n || ')';
    end loop;
    update public.quiz_folders set parent_id = old.parent_id, name = candidate where id = child.id;
  end loop;
  return old;
end;
$$;

create trigger quiz_folders_lift_contents
  before delete on public.quiz_folders
  for each row execute function private.lift_quiz_folder_contents();

revoke all on function private.check_quiz_folder(), private.check_quiz_folder_owner(),
  private.lift_quiz_folder_contents() from public, anon, authenticated;
