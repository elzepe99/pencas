-- ════════════════════════════════════════════════════════════════════════
-- Penca multi-torneo · esquema base
-- Postgres (Supabase). Claves UUID y created_at/updated_at en todas las tablas.
-- ════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

create type public.global_role as enum ('player', 'admin');
create type public.group_role as enum ('admin', 'player');
create type public.match_status as enum ('scheduled', 'live', 'finished', 'postponed', 'cancelled');
create type public.tournament_status as enum ('upcoming', 'live', 'finished');
create type public.tournament_source as enum ('api', 'manual');
create type public.tournament_kind as enum ('club', 'national');
create type public.theme_pref as enum ('light', 'dark');

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Código de invitación: 4 letras + guion + 2 dígitos, sin caracteres ambiguos (igual que src/lib/domain/invite.ts)
create or replace function public.gen_invite_code() returns text
language plpgsql volatile as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  digits constant text := '23456789';
  code text := '';
begin
  for i in 1..4 loop
    code := code || substr(letters, 1 + floor(random() * length(letters))::int, 1);
  end loop;
  code := code || '-';
  for i in 1..2 loop
    code := code || substr(digits, 1 + floor(random() * length(digits))::int, 1);
  end loop;
  return code;
end $$;

-- Normaliza nombres de jugadores para comparar el goleador (igual que normalizeName en TS)
create or replace function public.normalize_name(s text) returns text
language sql immutable as $$
  select trim(regexp_replace(regexp_replace(
    translate(lower(coalesce(s, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
    '[^a-z0-9 ]+', ' ', 'g'), '\s+', ' ', 'g'))
$$;

-- ─── Usuarios (perfil público; la contraseña la maneja Supabase Auth con bcrypt) ───
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 40),
  email text,
  username text unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  avatar_url text,
  role public.global_role not null default 'player',
  auth_provider text not null default 'email',
  theme public.theme_pref not null default 'light',
  notify_before_close boolean not null default true,
  notify_results boolean not null default true,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── Torneos ───
create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  season text not null check (char_length(season) between 1 and 40),
  kind public.tournament_kind not null default 'club',
  status public.tournament_status not null default 'upcoming',
  source public.tournament_source not null default 'manual',
  api_league_id integer,
  api_season integer,
  has_champion boolean not null default true,
  has_scorer boolean not null default true,
  starts_at timestamptz, -- primer kickoff: cierra los especiales (lo mantiene un trigger)
  accent_color text not null default '#4a80f0' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  auto_sync boolean not null default true,
  last_fixture_sync_at timestamptz,
  scorer_suggestions text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint api_source_needs_ids check (source = 'manual' or (api_league_id is not null and api_season is not null))
);
create unique index tournaments_api_uq on public.tournaments (api_league_id, api_season) where api_league_id is not null;

create table public.phases (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  sort_order integer not null default 0,
  api_round text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, name)
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  short_name text not null check (char_length(short_name) between 1 and 4),
  logo_url text,
  api_team_id integer unique,
  color_primary text not null default '#1d2230',
  color_secondary text not null default '#ffffff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  phase_id uuid not null references public.phases (id) on delete cascade,
  home_team_id uuid references public.teams (id), -- null mientras el cruce no esté definido
  away_team_id uuid references public.teams (id),
  placeholder_label text,
  leg text check (leg in ('Ida', 'Vuelta')),
  kickoff_at timestamptz,
  status public.match_status not null default 'scheduled',
  home_goals_90 smallint check (home_goals_90 between 0 and 30),
  away_goals_90 smallint check (away_goals_90 between 0 and 30),
  elapsed smallint,
  api_fixture_id bigint unique,
  manual_override boolean not null default false, -- "no pisar con la API"
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goals_both_or_none check ((home_goals_90 is null) = (away_goals_90 is null)),
  constraint different_teams check (home_team_id is null or away_team_id is null or home_team_id <> away_team_id)
);
create index matches_tournament_idx on public.matches (tournament_id, kickoff_at);
create index matches_phase_idx on public.matches (phase_id);
create index matches_live_idx on public.matches (status, kickoff_at) where status in ('scheduled', 'live');

-- ─── Pronósticos ───
create table public.predictions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  match_id uuid not null references public.matches (id) on delete cascade,
  home_goals smallint not null check (home_goals between 0 and 30),
  away_goals smallint not null check (away_goals between 0 and 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, match_id)
);
create index predictions_match_idx on public.predictions (match_id);

create table public.special_predictions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  champion_team_id uuid references public.teams (id),
  scorer_name text check (char_length(scorer_name) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, tournament_id)
);

create table public.tournament_results (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null unique references public.tournaments (id) on delete cascade,
  champion_team_id uuid references public.teams (id),
  top_scorer_names text[] not null default '{}', -- uno, o todos los empatados
  scorer_candidates jsonb not null default '[]', -- [{name, goals, assists, minutes}] para el desempate
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── Grupos ───
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  prize_description text check (char_length(prize_description) <= 280),
  invite_code text not null unique default public.gen_invite_code(),
  pts_exact smallint not null default 3 check (pts_exact between 0 and 100),
  pts_outcome smallint not null default 1 check (pts_outcome between 0 and 100),
  pts_champion smallint not null default 10 check (pts_champion between 0 and 100),
  pts_scorer smallint not null default 5 check (pts_scorer between 0 and 100),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exact_ge_outcome check (pts_exact >= pts_outcome)
);
create index groups_tournament_idx on public.groups (tournament_id);

create table public.memberships (
  id uuid not null default gen_random_uuid() unique,
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.group_role not null default 'player',
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

-- Tabla materializada: la escribe solo recalc_group()
create table public.group_standings (
  id uuid not null default gen_random_uuid() unique,
  group_id uuid not null,
  user_id uuid not null,
  points integer not null default 0,
  exact_hits integer not null default 0,
  outcome_hits integer not null default 0,
  champion_hit boolean not null default false,
  scorer_hit boolean not null default false,
  rank integer,
  prev_rank integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id),
  foreign key (group_id, user_id) references public.memberships (group_id, user_id) on delete cascade
);

-- ─── Sync, auditoría y configuración ───
create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid references public.tournaments (id) on delete cascade, -- null = poll de vivo multi-torneo
  kind text not null check (kind in ('fixtures', 'live', 'plan')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'error', 'skipped')),
  requests integer not null default 0,
  changes integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sync_runs_recent_idx on public.sync_runs (started_at desc);

create table public.api_usage (
  id uuid not null default gen_random_uuid() unique,
  day date primary key,
  requests integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index audit_log_recent_idx on public.audit_log (created_at desc);

create table public.app_settings (
  id uuid not null default gen_random_uuid() unique,
  key text primary key,
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at automático
do $$
declare t text;
begin
  foreach t in array array['profiles','tournaments','phases','teams','matches','predictions','special_predictions',
    'tournament_results','groups','memberships','group_standings','sync_runs','api_usage','audit_log','app_settings']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;
