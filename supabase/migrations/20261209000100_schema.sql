-- Etappe 1: Datenmodell (CLAUDE.md Abschnitt 4).
-- Hilfsfunktionen liegen im Schema `private`, das Supabase NICHT als API veröffentlicht.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------------

-- Lehrkraft = angemeldet und NICHT anonym (SuS nutzen Anonymous Sign-In).
create or replace function private.is_teacher()
returns boolean
language sql
stable
set search_path = ''
as $$
  select auth.uid() is not null
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quizze und Team-Listen (gehören der Lehrkraft)
-- ---------------------------------------------------------------------------

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 2000),
  tags text[] not null default '{}',
  settings jsonb not null default '{}' check (jsonb_typeof(settings) = 'object'),
  questions jsonb not null default '[]' check (jsonb_typeof(questions) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index quizzes_owner_idx on public.quizzes (owner_id);
create index quizzes_tags_idx on public.quizzes using gin (tags);

create trigger quizzes_updated_at
  before update on public.quizzes
  for each row execute function private.set_updated_at();

create table public.team_presets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  -- [{ "name": "...", "color": "#...", "icon": "...", "members": ["AB","CD"] }]
  -- members = Kürzel, KEINE Klarnamen
  teams jsonb not null default '[]' check (jsonb_typeof(teams) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index team_presets_owner_idx on public.team_presets (owner_id);

create trigger team_presets_updated_at
  before update on public.team_presets
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Spiele
-- ---------------------------------------------------------------------------

create table public.games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quiz_id uuid references public.quizzes (id) on delete set null,
  quiz_title text not null,
  pin text not null check (pin ~ '^[0-9]{6}$'),
  mode text not null check (mode in ('single', 'team')),
  settings jsonb not null default '{}' check (jsonb_typeof(settings) = 'object'),
  status text not null default 'lobby'
    check (status in ('lobby', 'question', 'closed', 'reveal', 'leaderboard', 'finished')),
  current_index int not null default -1,
  round int not null default 1 check (round in (1, 2)),
  question_count int not null check (question_count >= 0),
  public_question jsonb,
  reveal jsonb,
  distribution jsonb,
  leaderboard jsonb,
  phase_started_at timestamptz,
  phase_ends_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  check (current_index >= -1 and current_index < greatest(question_count, 1))
);

-- PIN eindeutig unter aktiven Spielen
create unique index games_active_pin_idx on public.games (pin) where status <> 'finished';
create index games_owner_idx on public.games (owner_id);
create index games_expires_idx on public.games (expires_at);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  color text,
  icon text,
  sort int not null default 0,
  score numeric not null default 0
);

create index teams_game_idx on public.teams (game_id);

-- Kürzel-Liste (nur bei Zuteilung 'roster' bzw. Spitznamen-Modus 'roster')
create table public.roster (
  game_id uuid not null references public.games (id) on delete cascade,
  code text not null check (char_length(code) between 1 and 20),
  team_id uuid references public.teams (id) on delete cascade,
  primary key (game_id, code)
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null, -- anonyme Auth-ID
  nickname text not null check (char_length(nickname) between 1 and 20),
  avatar text, -- Tier-Piktogramm bei Zufallsnamen (CLAUDE.md 5.4)
  team_id uuid references public.teams (id) on delete set null,
  score numeric not null default 0,
  kicked boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (game_id, user_id),
  unique (game_id, nickname)
);

create index players_game_idx on public.players (game_id);
create index players_user_idx on public.players (user_id);
create index players_team_idx on public.players (team_id);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  question_index int not null check (question_index >= 0),
  round int not null default 1 check (round in (1, 2)),
  payload jsonb not null,
  confidence int check (confidence between 1 and 3),
  response_ms int check (response_ms >= 0),
  created_at timestamptz not null default now(),
  -- vom Host beim Auflösen gesetzt:
  correctness numeric check (correctness between 0 and 1),
  points numeric,
  feedback text,
  unique (game_id, player_id, question_index, round)
);

create index answers_game_question_idx on public.answers (game_id, question_index, round);
create index answers_player_idx on public.answers (player_id);

-- Sperrliste für Spitznamen (nur intern; Lehrkraft kann Einträge per SQL ergänzen)
create table private.blocked_words (
  word text primary key check (word = lower(word))
);
