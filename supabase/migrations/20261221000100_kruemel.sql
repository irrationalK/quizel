-- Krümel (Hausaufgaben), Etappe K1: Zugangskarten, Hausaufgaben, Versuche (siehe KRUEMEL.md).
--
-- Kinder melden sich mit einer persönlichen Karte an (anonyme Sitzung → Kind). Lehrkräfte geben
-- Quizze als Hausaufgabe für eine Kursliste auf. Geprüft wird in der Edge Function
-- `kruemel-check` mit dem service_role-Schlüssel; die Lösungen (assignment_questions) können
-- SuS nie lesen. Versuche schreibt nur die Edge Function über kruemel_record_attempt.

-- ---------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------

create table public.kruemel_students (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  course_list_id uuid not null references public.course_lists (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  card_code text not null unique check (card_code ~ '^[A-Z0-9]{8}$'),
  card_issued_at timestamptz not null default now(),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (course_list_id, name)
);

create index kruemel_students_owner_idx on public.kruemel_students (owner_id);

-- angemeldete Geräte: anonyme Sitzung → Kind (ein Gerät gehört genau einem Kind)
create table public.kruemel_devices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  student_id uuid not null references public.kruemel_students (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index kruemel_devices_student_idx on public.kruemel_devices (student_id);

-- Fehlversuche beim Einlösen (Schutz vor Durchprobieren), nur intern
create table private.kruemel_redeem_failures (
  user_id uuid not null,
  at timestamptz not null default now()
);

create index kruemel_redeem_failures_idx on private.kruemel_redeem_failures (user_id, at);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quiz_id uuid references public.quizzes (id) on delete set null,
  course_list_id uuid not null references public.course_lists (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  note text check (note is null or char_length(note) <= 1000),
  settings jsonb not null default '{}',
  public_questions jsonb not null check (jsonb_typeof(public_questions) = 'array'),
  question_count int not null check (question_count between 1 and 200),
  release_at timestamptz not null,
  due_at timestamptz not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_at > release_at)
);

create index assignments_owner_idx on public.assignments (owner_id);
create index assignments_course_idx on public.assignments (course_list_id, release_at);
create index assignments_expires_idx on public.assignments (expires_at);

-- Schnappschuss MIT Lösungen: nur Besitzerin (lesen) und Edge Function
create table public.assignment_questions (
  assignment_id uuid primary key references public.assignments (id) on delete cascade,
  questions jsonb not null check (jsonb_typeof(questions) = 'array')
);

-- Stand je Kind
create table public.assignment_progress (
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.kruemel_students (id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  late boolean not null default false,
  score numeric not null default 0 check (score between 0 and 1),
  closed_count int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);

create index assignment_progress_student_idx on public.assignment_progress (student_id);

-- jeder Versuch (höchstens 2 je Frage)
create table public.assignment_attempts (
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.kruemel_students (id) on delete cascade,
  question_index int not null check (question_index >= 0),
  attempt int not null check (attempt in (1, 2)),
  payload jsonb not null,
  correctness numeric check (correctness is null or correctness between 0 and 1),
  feedback text,
  closed boolean not null default false,
  reveal jsonb,                        -- Lösung + Erklärung, erst wenn die Frage abgeschlossen ist
  late boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (assignment_id, student_id, question_index, attempt)
);

create index assignment_attempts_student_idx on public.assignment_attempts (student_id);

-- angefangene Eingabe je Frage (Weitermachen nach Neuladen)
create table public.assignment_drafts (
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.kruemel_students (id) on delete cascade,
  question_index int not null check (question_index >= 0),
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (assignment_id, student_id, question_index)
);

-- ---------------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------------

-- Kind der aktuellen (anonymen) Sitzung, nur wenn aktiv
create or replace function private.kruemel_student_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.student_id
  from public.kruemel_devices d
  join public.kruemel_students s on s.id = d.student_id and s.active
  where d.user_id = auth.uid();
$$;

-- Kurs des aktuellen Kindes
create or replace function private.kruemel_course_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.course_list_id
  from public.kruemel_devices d
  join public.kruemel_students s on s.id = d.student_id and s.active
  where d.user_id = auth.uid();
$$;

create or replace function private.owns_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_teacher() and exists (
    select 1 from public.assignments a where a.id = p_assignment_id and a.owner_id = auth.uid()
  );
$$;

-- Zufälliger Karten-Code: 8 Zeichen ohne Verwechslungsgefahr (ohne 0/O, 1/I/L)
create or replace function private.kruemel_new_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
begin
  loop
    v_bytes := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
    v_code := '';
    for i in 0..7 loop
      -- je zwei Bytes, damit die Verteilung über 31 Zeichen fast gleichmäßig ist
      v_code := v_code || substr(v_alphabet,
        ((get_byte(v_bytes, 2 * i) * 256 + get_byte(v_bytes, 2 * i + 1)) % 31) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.kruemel_students where card_code = v_code);
  end loop;
  return v_code;
end;
$$;

-- Code aus der Eingabe: Großbuchstaben, nur Buchstaben/Ziffern
create or replace function private.kruemel_clean_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- Fragen, die gewertet werden (ohne Umfrage/Infofolie), bzw. die abgeschlossen werden müssen
create or replace function private.kruemel_question_counts(p_questions jsonb)
returns table (gradable int, required int)
language sql
immutable
set search_path = ''
as $$
  select
    count(*) filter (where q ->> 'type' not in ('poll', 'slide'))::int,
    count(*) filter (where q ->> 'type' <> 'slide')::int
  from jsonb_array_elements(p_questions) q;
$$;

-- Stand eines Kindes neu berechnen (bester Versuch je Frage, nicht bearbeitet = 0)
create or replace function private.kruemel_refresh_progress(p_assignment_id uuid, p_student_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_questions jsonb;
  v_due timestamptz;
  v_gradable int;
  v_required int;
  v_sum numeric;
  v_closed int;
  v_finished timestamptz;
begin
  select q.questions, a.due_at into v_questions, v_due
  from public.assignments a
  join public.assignment_questions q on q.assignment_id = a.id
  where a.id = p_assignment_id;

  select c.gradable, c.required into v_gradable, v_required
  from private.kruemel_question_counts(v_questions) c;

  select coalesce(sum(best), 0) into v_sum
  from (
    select max(t.correctness) as best
    from public.assignment_attempts t
    where t.assignment_id = p_assignment_id and t.student_id = p_student_id
      and (v_questions -> t.question_index ->> 'type') not in ('poll', 'slide')
    group by t.question_index
  ) b;

  select count(distinct t.question_index), max(t.created_at)
  into v_closed, v_finished
  from public.assignment_attempts t
  where t.assignment_id = p_assignment_id and t.student_id = p_student_id and t.closed;

  update public.assignment_progress p
  set score = case when v_gradable > 0 then least(1, v_sum / v_gradable) else 1 end,
      closed_count = v_closed,
      finished_at = case when v_closed >= v_required then coalesce(p.finished_at, v_finished) end,
      late = case when v_closed >= v_required
        then coalesce(p.finished_at, v_finished) > v_due else false end,
      updated_at = now()
  where p.assignment_id = p_assignment_id and p.student_id = p_student_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------------

-- Ablauf 12 Monate nach der Frist; feste Felder nach dem Anlegen unveränderlich;
-- Freigabe nur verschiebbar, solange noch niemand angefangen hat
create or replace function private.assignments_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.owner_id <> old.owner_id or new.course_list_id <> old.course_list_id
      or new.quiz_id is distinct from old.quiz_id and new.quiz_id is not null
      or new.public_questions <> old.public_questions
      or new.question_count <> old.question_count then
      perform private.fail('assignment_fixed');
    end if;
    if new.release_at <> old.release_at and exists (
      select 1 from public.assignment_progress p where p.assignment_id = old.id
    ) then
      perform private.fail('assignment_started');
    end if;
  end if;
  new.expires_at := new.due_at + interval '12 months';
  new.updated_at := now();
  return new;
end;
$$;

create trigger assignments_before_write
  before insert or update on public.assignments
  for each row execute function private.assignments_before_write();

-- Frist geändert: „verspätet“ neu berechnen
create or replace function private.assignments_after_due_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.assignment_progress p
  set late = p.finished_at is not null and p.finished_at > new.due_at
  where p.assignment_id = new.id;
  update public.assignment_attempts t
  set late = t.created_at > new.due_at
  where t.assignment_id = new.id;
  return null;
end;
$$;

create trigger assignments_after_due_change
  after update of due_at on public.assignments
  for each row when (new.due_at <> old.due_at)
  execute function private.assignments_after_due_change();

-- ---------------------------------------------------------------------------
-- RLS und Rechte
-- ---------------------------------------------------------------------------

alter table public.kruemel_students enable row level security;
alter table public.kruemel_devices enable row level security;
alter table private.kruemel_redeem_failures enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_questions enable row level security;
alter table public.assignment_progress enable row level security;
alter table public.assignment_attempts enable row level security;
alter table public.assignment_drafts enable row level security;

-- Kinder: nur die Besitzerin liest; anlegen/ändern über RPCs
create policy kruemel_students_owner_select on public.kruemel_students
  for select to authenticated
  using (private.is_teacher() and owner_id = auth.uid());

-- Geräte: Besitzerin liest (Anzahl) und kann einzelne abmelden
create policy kruemel_devices_owner_select on public.kruemel_devices
  for select to authenticated
  using (private.is_teacher() and exists (
    select 1 from public.kruemel_students s where s.id = student_id and s.owner_id = auth.uid()
  ));
create policy kruemel_devices_owner_delete on public.kruemel_devices
  for delete to authenticated
  using (private.is_teacher() and exists (
    select 1 from public.kruemel_students s where s.id = student_id and s.owner_id = auth.uid()
  ));

-- Hausaufgaben: Besitzerin alles (anlegen über create_assignment); Kinder lesen freigegebene
-- Hausaufgaben ihres Kurses
create policy assignments_owner_select on public.assignments
  for select to authenticated
  using (private.is_teacher() and owner_id = auth.uid());
create policy assignments_owner_update on public.assignments
  for update to authenticated
  using (private.is_teacher() and owner_id = auth.uid())
  with check (private.is_teacher() and owner_id = auth.uid());
create policy assignments_owner_delete on public.assignments
  for delete to authenticated
  using (private.is_teacher() and owner_id = auth.uid());
create policy assignments_student_select on public.assignments
  for select to authenticated
  using (release_at <= now() and course_list_id = private.kruemel_course_id());

create policy assignment_questions_owner_select on public.assignment_questions
  for select to authenticated
  using (private.owns_assignment(assignment_id));

create policy assignment_progress_owner_select on public.assignment_progress
  for select to authenticated
  using (private.owns_assignment(assignment_id));
create policy assignment_progress_owner_delete on public.assignment_progress
  for delete to authenticated
  using (private.owns_assignment(assignment_id));
create policy assignment_progress_student_select on public.assignment_progress
  for select to authenticated
  using (student_id = private.kruemel_student_id());

create policy assignment_attempts_owner_select on public.assignment_attempts
  for select to authenticated
  using (private.owns_assignment(assignment_id));
create policy assignment_attempts_owner_delete on public.assignment_attempts
  for delete to authenticated
  using (private.owns_assignment(assignment_id));
create policy assignment_attempts_student_select on public.assignment_attempts
  for select to authenticated
  using (student_id = private.kruemel_student_id());

create policy assignment_drafts_owner_select on public.assignment_drafts
  for select to authenticated
  using (private.owns_assignment(assignment_id));
create policy assignment_drafts_student_select on public.assignment_drafts
  for select to authenticated
  using (student_id = private.kruemel_student_id());

revoke all on public.kruemel_students, public.kruemel_devices, public.assignments,
  public.assignment_questions, public.assignment_progress, public.assignment_attempts,
  public.assignment_drafts from public, anon, authenticated;
revoke all on private.kruemel_redeem_failures from public, anon, authenticated;

grant select on public.kruemel_students to authenticated;
grant select, delete on public.kruemel_devices to authenticated;
grant select, delete on public.assignments to authenticated;
grant update (title, note, release_at, due_at, settings) on public.assignments to authenticated;
grant select on public.assignment_questions to authenticated;
grant select, delete on public.assignment_progress to authenticated;
grant select, delete on public.assignment_attempts to authenticated;
grant select on public.assignment_drafts to authenticated;

grant all on public.kruemel_students, public.kruemel_devices, public.assignments,
  public.assignment_questions, public.assignment_progress, public.assignment_attempts,
  public.assignment_drafts to service_role;

grant execute on function private.kruemel_student_id() to authenticated;
grant execute on function private.kruemel_course_id() to authenticated;
grant execute on function private.owns_assignment(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPCs Lehrkraft
-- ---------------------------------------------------------------------------

-- Kinder aus der Kursliste übernehmen: fehlende anlegen (mit Code), entfernte deaktivieren,
-- zurückgekehrte wieder aktivieren. Rückgabe: alle Kinder mit Code und Geräte-Anzahl.
create or replace function public.kruemel_sync_students(p_course_list_id uuid)
returns table (
  id uuid, name text, card_code text, card_issued_at timestamptz, active boolean, devices int
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_members text[];
  v_name text;
begin
  if not private.is_teacher() then
    perform private.fail('forbidden');
  end if;
  select c.members into v_members
  from public.course_lists c
  where c.id = p_course_list_id and c.owner_id = auth.uid()
  for update;
  if not found then
    perform private.fail('forbidden');
  end if;

  foreach v_name in array v_members loop
    v_name := private.clean_name(v_name);
    continue when v_name = '' or char_length(v_name) > 40;
    insert into public.kruemel_students (owner_id, course_list_id, name, card_code)
    values (auth.uid(), p_course_list_id, v_name, private.kruemel_new_code())
    on conflict (course_list_id, name) do update set active = true
      where public.kruemel_students.active = false;
  end loop;

  update public.kruemel_students s
  set active = false
  where s.course_list_id = p_course_list_id and s.active
    and not exists (
      select 1 from unnest(v_members) m where private.clean_name(m) = s.name
    );

  return query
  select s.id, s.name, s.card_code, s.card_issued_at, s.active,
    (select count(*)::int from public.kruemel_devices d where d.student_id = s.id)
  from public.kruemel_students s
  where s.course_list_id = p_course_list_id
  order by s.active desc, s.name;
end;
$$;

-- Neue Karte: neuer Code, alle Geräte des Kindes werden abgemeldet
create or replace function public.kruemel_new_card(p_student_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text := private.kruemel_new_code();
begin
  if not private.is_teacher() then
    perform private.fail('forbidden');
  end if;
  update public.kruemel_students s
  set card_code = v_code, card_issued_at = now()
  where s.id = p_student_id and s.owner_id = auth.uid();
  if not found then
    perform private.fail('forbidden');
  end if;
  delete from public.kruemel_devices d where d.student_id = p_student_id;
  return v_code;
end;
$$;

-- Hausaufgabe aufgeben: Quiz und Kursliste müssen der Lehrkraft gehören
create or replace function public.create_assignment(
  p_quiz_id uuid,
  p_course_list_id uuid,
  p_title text,
  p_note text,
  p_settings jsonb,
  p_questions jsonb,
  p_public_questions jsonb,
  p_release_at timestamptz,
  p_due_at timestamptz
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count int;
begin
  if not private.is_teacher() then
    perform private.fail('forbidden');
  end if;
  if p_quiz_id is not null and not exists (
    select 1 from public.quizzes q where q.id = p_quiz_id and q.owner_id = auth.uid()
  ) then
    perform private.fail('forbidden');
  end if;
  if not exists (
    select 1 from public.course_lists c where c.id = p_course_list_id and c.owner_id = auth.uid()
  ) then
    perform private.fail('forbidden');
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_typeof(p_public_questions) <> 'array' then
    perform private.fail('questions_invalid');
  end if;
  v_count := jsonb_array_length(p_questions);
  if v_count = 0 or v_count <> jsonb_array_length(p_public_questions) then
    perform private.fail('questions_invalid');
  end if;
  if p_release_at is null or p_due_at is null or p_due_at <= p_release_at then
    perform private.fail('dates_invalid');
  end if;

  insert into public.assignments (
    owner_id, quiz_id, course_list_id, title, note, settings, public_questions,
    question_count, release_at, due_at, expires_at
  ) values (
    auth.uid(), p_quiz_id, p_course_list_id, btrim(p_title), nullif(btrim(coalesce(p_note, '')), ''),
    coalesce(p_settings, '{}'), p_public_questions, v_count, p_release_at, p_due_at, p_due_at
  ) returning assignments.id into v_id;

  insert into public.assignment_questions (assignment_id, questions) values (v_id, p_questions);
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPCs SuS
-- ---------------------------------------------------------------------------

-- Karte einlösen: dieses Gerät gehört ab jetzt dem Kind der Karte
create or replace function public.kruemel_redeem_card(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := private.kruemel_clean_code(p_code);
  s public.kruemel_students;
  v_course text;
begin
  if v_uid is null or private.is_teacher() then
    perform private.fail('anonymous_only');
  end if;
  if (select count(*) from private.kruemel_redeem_failures f
      where f.user_id = v_uid and f.at > now() - interval '1 hour') >= 10 then
    perform private.fail('too_many_attempts');
  end if;

  select * into s from public.kruemel_students st
  where st.card_code = v_code and st.active;
  if not found then
    insert into private.kruemel_redeem_failures (user_id) values (v_uid);
    return jsonb_build_object('ok', false);
  end if;

  insert into public.kruemel_devices (user_id, student_id) values (v_uid, s.id)
  on conflict (user_id) do update
    set student_id = excluded.student_id, created_at = now(), last_seen = now();

  select c.name into v_course from public.course_lists c where c.id = s.course_list_id;
  return jsonb_build_object('ok', true, 'student_id', s.id, 'name', s.name, 'course', v_course);
end;
$$;

-- Eigener Name und Kurs (null = nicht angemeldet); merkt die letzte Nutzung
create or replace function public.kruemel_me()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  select jsonb_build_object('student_id', s.id, 'name', s.name, 'course', c.name)
  into v_result
  from public.kruemel_devices d
  join public.kruemel_students s on s.id = d.student_id and s.active
  join public.course_lists c on c.id = s.course_list_id
  where d.user_id = auth.uid();

  if v_result is not null then
    update public.kruemel_devices d set last_seen = now()
    where d.user_id = auth.uid() and d.last_seen < now() - interval '1 hour';
  end if;
  return v_result;
end;
$$;

-- Freigegebene Hausaufgaben des eigenen Kurses mit eigenem Stand
create or replace function public.kruemel_my_assignments()
returns table (
  id uuid, title text, note text, release_at timestamptz, due_at timestamptz,
  question_count int, started_at timestamptz, finished_at timestamptz, late boolean,
  score numeric, closed_count int
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.title, a.note, a.release_at, a.due_at, a.question_count,
    p.started_at, p.finished_at, coalesce(p.late, false), p.score, coalesce(p.closed_count, 0)
  from public.assignments a
  left join public.assignment_progress p
    on p.assignment_id = a.id and p.student_id = private.kruemel_student_id()
  where a.course_list_id = private.kruemel_course_id() and a.release_at <= now()
  order by a.due_at desc;
$$;

-- Angefangene Eingabe speichern (nichts, wenn die Frage schon abgeschlossen ist)
create or replace function public.kruemel_save_draft(
  p_assignment_id uuid,
  p_question_index int,
  p_payload jsonb
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid := private.kruemel_student_id();
  a public.assignments;
begin
  if v_student is null then
    perform private.fail('not_signed_in');
  end if;
  select * into a from public.assignments x
  where x.id = p_assignment_id and x.course_list_id = private.kruemel_course_id()
    and x.release_at <= now();
  if not found then
    perform private.fail('assignment_not_found');
  end if;
  if p_question_index < 0 or p_question_index >= a.question_count then
    perform private.fail('question_invalid');
  end if;
  if p_payload is null or octet_length(p_payload::text) > 20000 then
    perform private.fail('payload_invalid');
  end if;
  if exists (
    select 1 from public.assignment_attempts t
    where t.assignment_id = p_assignment_id and t.student_id = v_student
      and t.question_index = p_question_index and t.closed
  ) then
    return false;
  end if;

  insert into public.assignment_drafts (assignment_id, student_id, question_index, payload)
  values (p_assignment_id, v_student, p_question_index, p_payload)
  on conflict (assignment_id, student_id, question_index) do update
    set payload = excluded.payload, updated_at = now();
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Nur für die Edge Function kruemel-check (service_role)
-- ---------------------------------------------------------------------------

-- Kontext für einen Versuch: Kind aus der Sitzung, Frage MIT Lösung, bisherige Versuche
create or replace function public.kruemel_attempt_context(
  p_user_id uuid,
  p_assignment_id uuid,
  p_question_index int
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student uuid;
  v_course uuid;
  a public.assignments;
  v_question jsonb;
  v_attempts jsonb;
begin
  select s.id, s.course_list_id into v_student, v_course
  from public.kruemel_devices d
  join public.kruemel_students s on s.id = d.student_id and s.active
  where d.user_id = p_user_id;
  if v_student is null then
    perform private.fail('not_signed_in');
  end if;

  select * into a from public.assignments x
  where x.id = p_assignment_id and x.course_list_id = v_course and x.release_at <= now();
  if not found then
    perform private.fail('assignment_not_found');
  end if;
  if p_question_index < 0 or p_question_index >= a.question_count then
    perform private.fail('question_invalid');
  end if;

  select q.questions -> p_question_index into v_question
  from public.assignment_questions q where q.assignment_id = a.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'attempt', t.attempt, 'payload', t.payload, 'correctness', t.correctness, 'closed', t.closed
  ) order by t.attempt), '[]')
  into v_attempts
  from public.assignment_attempts t
  where t.assignment_id = a.id and t.student_id = v_student and t.question_index = p_question_index;

  return jsonb_build_object(
    'student_id', v_student,
    'question', v_question,
    'attempts', v_attempts,
    'settings', a.settings
  );
end;
$$;

-- Versuch speichern; die Datenbank entscheidet, ob die Frage damit abgeschlossen ist
-- (richtig, Umfrage/Infofolie oder zweiter Versuch). Lösung nur bei Abschluss.
create or replace function public.kruemel_record_attempt(
  p_user_id uuid,
  p_assignment_id uuid,
  p_question_index int,
  p_payload jsonb,
  p_correctness numeric,
  p_feedback text,
  p_reveal jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student uuid;
  v_course uuid;
  a public.assignments;
  v_type text;
  v_attempt int;
  v_closed boolean;
  v_correctness numeric;
begin
  select s.id, s.course_list_id into v_student, v_course
  from public.kruemel_devices d
  join public.kruemel_students s on s.id = d.student_id and s.active
  where d.user_id = p_user_id;
  if v_student is null then
    perform private.fail('not_signed_in');
  end if;

  select * into a from public.assignments x
  where x.id = p_assignment_id and x.course_list_id = v_course and x.release_at <= now();
  if not found then
    perform private.fail('assignment_not_found');
  end if;
  if p_question_index < 0 or p_question_index >= a.question_count then
    perform private.fail('question_invalid');
  end if;

  select q.questions -> p_question_index ->> 'type' into v_type
  from public.assignment_questions q where q.assignment_id = a.id;
  if v_type = 'slide' then
    perform private.fail('question_invalid');
  end if;

  -- Stand anlegen und sperren: Versuche eines Kindes laufen nacheinander
  insert into public.assignment_progress (assignment_id, student_id)
  values (a.id, v_student)
  on conflict do nothing;
  perform 1 from public.assignment_progress p
  where p.assignment_id = a.id and p.student_id = v_student
  for update;

  if exists (
    select 1 from public.assignment_attempts t
    where t.assignment_id = a.id and t.student_id = v_student
      and t.question_index = p_question_index and t.closed
  ) then
    perform private.fail('question_closed');
  end if;

  select coalesce(max(t.attempt), 0) + 1 into v_attempt
  from public.assignment_attempts t
  where t.assignment_id = a.id and t.student_id = v_student and t.question_index = p_question_index;
  if v_attempt > 2 then
    perform private.fail('question_closed');
  end if;

  v_correctness := case when v_type = 'poll' then null
    else greatest(0, least(1, coalesce(p_correctness, 0))) end;
  v_closed := v_type = 'poll' or v_attempt = 2 or v_correctness >= 1;

  insert into public.assignment_attempts (
    assignment_id, student_id, question_index, attempt, payload, correctness, feedback,
    closed, reveal, late
  ) values (
    a.id, v_student, p_question_index, v_attempt, p_payload, v_correctness,
    nullif(p_feedback, ''), v_closed, case when v_closed then p_reveal end, now() > a.due_at
  );

  delete from public.assignment_drafts dr
  where dr.assignment_id = a.id and dr.student_id = v_student
    and dr.question_index = p_question_index;

  perform private.kruemel_refresh_progress(a.id, v_student);

  return jsonb_build_object(
    'attempt', v_attempt,
    'correctness', v_correctness,
    'closed', v_closed,
    'late', now() > a.due_at
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Rechte der Funktionen
-- ---------------------------------------------------------------------------

revoke all on function private.kruemel_new_code() from public;
revoke all on function private.kruemel_clean_code(text) from public;
revoke all on function private.kruemel_question_counts(jsonb) from public;
revoke all on function private.kruemel_refresh_progress(uuid, uuid) from public, anon, authenticated;

revoke all on function public.kruemel_sync_students(uuid) from public, anon, authenticated;
revoke all on function public.kruemel_new_card(uuid) from public, anon, authenticated;
revoke all on function public.create_assignment(uuid, uuid, text, text, jsonb, jsonb, jsonb,
  timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.kruemel_redeem_card(text) from public, anon, authenticated;
revoke all on function public.kruemel_me() from public, anon, authenticated;
revoke all on function public.kruemel_my_assignments() from public, anon, authenticated;
revoke all on function public.kruemel_save_draft(uuid, int, jsonb) from public, anon, authenticated;
revoke all on function public.kruemel_attempt_context(uuid, uuid, int)
  from public, anon, authenticated;
revoke all on function public.kruemel_record_attempt(uuid, uuid, int, jsonb, numeric, text, jsonb)
  from public, anon, authenticated;

grant execute on function public.kruemel_sync_students(uuid) to authenticated;
grant execute on function public.kruemel_new_card(uuid) to authenticated;
grant execute on function public.create_assignment(uuid, uuid, text, text, jsonb, jsonb, jsonb,
  timestamptz, timestamptz) to authenticated;
grant execute on function public.kruemel_redeem_card(text) to authenticated;
grant execute on function public.kruemel_me() to authenticated;
grant execute on function public.kruemel_my_assignments() to authenticated;
grant execute on function public.kruemel_save_draft(uuid, int, jsonb) to authenticated;
grant execute on function public.kruemel_attempt_context(uuid, uuid, int) to service_role;
grant execute on function public.kruemel_record_attempt(uuid, uuid, int, jsonb, numeric, text, jsonb)
  to service_role;

-- ---------------------------------------------------------------------------
-- Aufräumen: Hausaufgaben 12 Monate nach der Frist, Geräte nach 13 Monaten ohne Nutzung.
-- Anonyme Konten mit Krümel-Gerät werden NICHT nach 14 Tagen gelöscht (sonst wäre das Kind
-- abgemeldet); sie fallen erst mit dem Gerät weg.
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
  v_assignments int;
  v_devices int;
  v_users int;
begin
  delete from public.games where expires_at < now();
  get diagnostics v_games = row_count;

  delete from public.assignments where expires_at < now();
  get diagnostics v_assignments = row_count;

  delete from public.kruemel_devices where last_seen < now() - interval '13 months';
  get diagnostics v_devices = row_count;

  delete from private.kruemel_redeem_failures where at < now() - interval '1 day';

  -- eigener Block: scheitert dieser Teil, bleibt das Übrige trotzdem gelöscht
  begin
    delete from auth.users
    where is_anonymous and created_at < now() - interval '14 days'
      and not exists (select 1 from public.players p where p.user_id = auth.users.id)
      and not exists (select 1 from public.kruemel_devices d where d.user_id = auth.users.id);
    get diagnostics v_users = row_count;
  exception when others then
    raise warning 'Anonyme Konten konnten nicht gelöscht werden: %', sqlerrm;
    v_users := -1;
  end;

  return jsonb_build_object('games', v_games, 'assignments', v_assignments,
    'kruemel_devices', v_devices, 'anonymous_users', v_users);
end;
$$;

revoke all on function private.cleanup_expired() from public, anon, authenticated;
