-- Triple Feature — initial schema (Supabase / Postgres)
-- Implements BACKEND.md. Cloud-from-day-one; offline-tolerant client (seed deck
-- ships bundled, this is the shared/cloud tier).
--
-- Run with: supabase db push   (or paste into the Supabase SQL editor)

-- ============================================================
-- Enums
-- ============================================================
create type puzzle_source as enum ('official', 'user');
create type puzzle_status as enum ('published', 'flagged', 'removed');
create type play_outcome  as enum ('solved_2', 'solved_3', 'missed');

-- ============================================================
-- users  (mirrors Supabase auth.users; public profile row)
-- ============================================================
create table public.users (
  id         uuid primary key references auth.users(id) on delete cascade,
  handle     text unique not null check (handle ~ '^[a-z0-9_.]{3,20}$'),
  created_at timestamptz not null default now()
);

-- ============================================================
-- puzzles  (WRITE-ONCE — see immutability trigger below)
-- ============================================================
create table public.puzzles (
  id             bigint generated always as identity primary key,
  title          text not null,
  accepts        text[] not null default '{}',
  clues          text[] not null,
  detail_tags    text[] not null default '{}',
  difficulty     text check (difficulty in ('easy','medium','hard')),
  source         puzzle_source not null,
  author_id      uuid references public.users(id),
  status         puzzle_status not null default 'published',
  daily_eligible boolean not null default false,   -- curator-only (see policies)
  created_at     timestamptz not null default now(),
  constraint three_clues check (cardinality(clues) = 3),
  constraint user_has_author check (source = 'official' or author_id is not null)
);
create index puzzles_published_idx on public.puzzles (source, status) where status = 'published';
create index puzzles_author_idx    on public.puzzles (author_id);
create index puzzles_tags_idx       on public.puzzles using gin (detail_tags);
create index puzzles_daily_pool_idx on public.puzzles (id) where daily_eligible;

-- Immutability: after insert, the clue payload + attribution can never change.
-- Only status + daily_eligible are mutable (moderation + curation, service-role).
create or replace function public.puzzles_immutable()
returns trigger language plpgsql as $$
begin
  if (new.title, new.accepts, new.clues, new.detail_tags, new.source, new.author_id, new.created_at)
     is distinct from
     (old.title, old.accepts, old.clues, old.detail_tags, old.source, old.author_id, old.created_at)
  then
    raise exception 'puzzles are write-once: only status and daily_eligible may change';
  end if;
  return new;
end $$;
create trigger puzzles_immutable_trg
  before update on public.puzzles
  for each row execute function public.puzzles_immutable();

-- ============================================================
-- plays  (APPEND-ONLY event log — the counter-hotspot fix)
-- ============================================================
create table public.plays (
  id         bigint generated always as identity primary key,
  puzzle_id  bigint not null references public.puzzles(id),
  user_id    uuid   not null references public.users(id),
  outcome    play_outcome not null,
  points     int    not null,
  played_at  timestamptz not null default now(),
  unique (user_id, puzzle_id)   -- one scored play per puzzle; also the "seen" set
);
create index plays_puzzle_idx on public.plays (puzzle_id, played_at);
create index plays_user_idx   on public.plays (user_id, played_at);

-- ============================================================
-- puzzle_stats  (rolled-up cache; rebuildable from plays)
-- ============================================================
create table public.puzzle_stats (
  puzzle_id  bigint primary key references public.puzzles(id),
  plays      int not null default 0,
  solved_2   int not null default 0,
  solved_3   int not null default 0,
  missed     int not null default 0,
  solve_rate numeric generated always as (
               case when plays = 0 then null
                    else (solved_2 + solved_3)::numeric / plays end) stored,
  updated_at timestamptz not null default now()
);

-- ============================================================
-- user_scores  (rolled-up leaderboard totals; derived)
-- ============================================================
create table public.user_scores (
  user_id      uuid primary key references public.users(id),
  play_points  bigint not null default 0,
  maker_points bigint not null default 0,
  overall      bigint generated always as (play_points + maker_points) stored,
  films_solved int not null default 0,
  day_streak   int not null default 0,
  updated_at   timestamptz not null default now()
);
create index user_scores_overall_idx on public.user_scores (overall desc);
create index user_scores_play_idx    on public.user_scores (play_points desc);
create index user_scores_maker_idx   on public.user_scores (maker_points desc);

-- ============================================================
-- daily_schedule  (curated, pre-locked; the daily wall)
-- ============================================================
create table public.daily_schedule (
  play_date  date primary key,
  puzzle_id  bigint not null references public.puzzles(id),
  locked     boolean not null default true
);

-- daily_results: per-user daily record (streak logic)
create table public.daily_results (
  user_id   uuid not null references public.users(id),
  play_date date not null,
  outcome   play_outcome not null,
  points    int not null,
  primary key (user_id, play_date)
);

-- ============================================================
-- reports  (moderation signal)
-- ============================================================
create table public.reports (
  id         bigint generated always as identity primary key,
  puzzle_id  bigint not null references public.puzzles(id),
  reporter   uuid   not null references public.users(id),
  reason     text   not null check (reason in ('unsolvable','offensive','duplicate','wrong')),
  created_at timestamptz not null default now(),
  unique (puzzle_id, reporter)
);

-- ============================================================
-- Row-Level Security  (enforces the trust model at the DB)
-- ============================================================
alter table public.users          enable row level security;
alter table public.puzzles        enable row level security;
alter table public.plays          enable row level security;
alter table public.puzzle_stats   enable row level security;
alter table public.user_scores    enable row level security;
alter table public.daily_schedule enable row level security;
alter table public.daily_results  enable row level security;
alter table public.reports        enable row level security;

-- users: everyone reads profiles; you write only your own.
create policy users_read   on public.users for select using (true);
create policy users_insert on public.users for insert with check (id = auth.uid());
create policy users_update on public.users for update using (id = auth.uid());

-- puzzles: anyone reads published; authed users insert their OWN user puzzles;
-- NO client UPDATE (immutability + status/daily are service-role only).
create policy puzzles_read on public.puzzles
  for select using (status = 'published' or author_id = auth.uid());
create policy puzzles_insert on public.puzzles
  for insert with check (
    source = 'user' and author_id = auth.uid()
    and status = 'published' and daily_eligible = false
  );
-- (no update/delete policy => denied for all non-service-role callers)

-- plays: you insert your own; you read your own (aggregates are public via stats).
create policy plays_insert on public.plays
  for insert with check (user_id = auth.uid());
create policy plays_read on public.plays
  for select using (user_id = auth.uid());

-- derived tables: clients read only; writes come from the service-role rollup job.
create policy stats_read  on public.puzzle_stats for select using (true);
create policy scores_read on public.user_scores  for select using (true);

-- daily schedule: clients may read only today or the past (never future puzzles).
create policy daily_read on public.daily_schedule
  for select using (play_date <= (now() at time zone 'utc')::date);

-- daily_results: your own only.
create policy dresults_read   on public.daily_results for select using (user_id = auth.uid());
create policy dresults_insert on public.daily_results for insert with check (user_id = auth.uid());

-- reports: you file your own; you don't read others'.
create policy reports_insert on public.reports for insert with check (reporter = auth.uid());
create policy reports_read   on public.reports for select using (reporter = auth.uid());

-- ============================================================
-- Notes
--  * Publish gates (shape, no-title-words, collision check, banned-content) run in
--    an Edge Function (service-role) BEFORE the insert — RLS is the backstop, the
--    Edge Function is the gate. See BACKEND.md §2.
--  * Rollup jobs (plays -> puzzle_stats, plays -> user_scores) run as service-role
--    on a ~2-min pg_cron / scheduled Edge Function cadence. See BACKEND.md §3, §5.
--  * daily_eligible is flipped only by curator/service-role. See BACKEND.md §4.
-- ============================================================
