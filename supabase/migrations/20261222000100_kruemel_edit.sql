-- Krümel K2: Hausaufgaben bearbeiten (KRUEMEL.md 4).
-- Vor der Freigabe ist alles änderbar (Kursliste, Fragen, Mischen, Zeiten, Titel, Hinweis).
-- Danach nur Titel, Hinweis und Frist; die Freigabe nur, solange noch niemand angefangen hat.
-- Die Regeln prüft der Trigger, damit sie auch für direkte Updates gelten.

create or replace function private.assignments_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_released boolean;
  v_started boolean;
begin
  if tg_op = 'UPDATE' then
    v_released := old.release_at <= now();
    v_started := exists (
      select 1 from public.assignment_progress p where p.assignment_id = old.id
    );
    if new.owner_id <> old.owner_id
      or new.quiz_id is distinct from old.quiz_id and new.quiz_id is not null then
      perform private.fail('assignment_fixed');
    end if;
    -- nur vor der Freigabe (und solange niemand angefangen hat)
    if (new.course_list_id <> old.course_list_id
        or new.public_questions <> old.public_questions
        or new.question_count <> old.question_count
        or new.settings <> old.settings)
      and (v_released or v_started) then
      perform private.fail('assignment_released');
    end if;
    if new.course_list_id <> old.course_list_id and not exists (
      select 1 from public.course_lists c
      where c.id = new.course_list_id and c.owner_id = old.owner_id
    ) then
      perform private.fail('forbidden');
    end if;
    if new.release_at <> old.release_at and v_started then
      perform private.fail('assignment_started');
    end if;
  end if;
  new.expires_at := new.due_at + interval '12 months';
  new.updated_at := now();
  return new;
end;
$$;

-- Bearbeiten in einem Schritt. Fragen (p_questions + p_public_questions) nur vor der Freigabe;
-- null = Fragen bleiben. Kursliste und Einstellungen: null = bleiben.
create or replace function public.update_assignment(
  p_id uuid,
  p_title text,
  p_note text,
  p_release_at timestamptz,
  p_due_at timestamptz,
  p_course_list_id uuid default null,
  p_settings jsonb default null,
  p_questions jsonb default null,
  p_public_questions jsonb default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a public.assignments;
  v_count int;
begin
  if not private.is_teacher() then
    perform private.fail('forbidden');
  end if;
  select * into a from public.assignments x where x.id = p_id and x.owner_id = auth.uid()
  for update;
  if not found then
    perform private.fail('forbidden');
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 200 then
    perform private.fail('title_invalid');
  end if;
  if p_release_at is null or p_due_at is null or p_due_at <= p_release_at then
    perform private.fail('dates_invalid');
  end if;
  if (p_questions is null) <> (p_public_questions is null) then
    perform private.fail('questions_invalid');
  end if;
  v_count := a.question_count;
  if p_questions is not null then
    if jsonb_typeof(p_questions) <> 'array' or jsonb_typeof(p_public_questions) <> 'array' then
      perform private.fail('questions_invalid');
    end if;
    v_count := jsonb_array_length(p_questions);
    if v_count = 0 or v_count <> jsonb_array_length(p_public_questions) then
      perform private.fail('questions_invalid');
    end if;
  end if;

  update public.assignments x set
    title = btrim(p_title),
    note = nullif(btrim(coalesce(p_note, '')), ''),
    release_at = p_release_at,
    due_at = p_due_at,
    course_list_id = coalesce(p_course_list_id, x.course_list_id),
    settings = coalesce(p_settings, x.settings),
    public_questions = coalesce(p_public_questions, x.public_questions),
    question_count = v_count
  where x.id = p_id;

  if p_questions is not null then
    update public.assignment_questions q set questions = p_questions where q.assignment_id = p_id;
    -- Entwürfe passten zu den alten Fragen (vor der Freigabe gibt es normalerweise keine)
    delete from public.assignment_drafts d where d.assignment_id = p_id;
  end if;
end;
$$;

revoke execute on function public.update_assignment(uuid, text, text, timestamptz, timestamptz,
  uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.update_assignment(uuid, text, text, timestamptz, timestamptz,
  uuid, jsonb, jsonb, jsonb) to authenticated;
