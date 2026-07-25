# Backend Architecture — Triple Feature

How the data layer works, why it's shaped this way, and where the landmines are.
Target stack: **Supabase (Postgres + Auth + Edge Functions)** per CLAUDE.md §7.

The guiding facts:
- **Puzzles are immutable** (write-once). This makes the write path trivially safe
  and the maker economy fair.
- **The expensive parts are reads, counters, and daily-puzzle integrity** — not the
  inserts. Design is organized around those three.
- **Publishing is instant-to-community**: a published puzzle is live in
  endless/community play immediately; the **daily is drawn only from a curated,
  pre-vetted pool** and never from live user content.

---

## 1. Data model (tables)

```
users ──< puzzles ──< plays >── users
  │           │
  │           ├──1:1── puzzle_stats        (rolled-up counters)
  │           └──<──── reports
  │
  ├──1:1── user_scores                     (rolled-up leaderboard totals)
  └──<──── daily_results

daily_schedule >── puzzles                 (curated pool only)
```

### 1.1 `puzzles` — write-once, the heart of it

```sql
create type puzzle_source as enum ('official', 'user');
create type puzzle_status as enum ('published', 'flagged', 'removed');

create table puzzles (
  id             bigint generated always as identity primary key,
  title          text not null,                 -- the answer
  accepts        text[] not null default '{}',  -- alt answers for the matcher
  clues          text[] not null,               -- exactly 3, ordered weak→strong
  detail_tags    text[] not null default '{}',  -- for the collision index
  difficulty     text,                          -- easy|medium|hard (authoring est.)
  source         puzzle_source not null,
  author_id      uuid references users(id),     -- NULL for official; permanent for user
  status         puzzle_status not null default 'published',
  daily_eligible boolean not null default false,-- curated-pool flag (see §4)
  created_at     timestamptz not null default now(),

  constraint three_clues check (cardinality(clues) = 3)
);

-- Immutability enforced in code + a trigger: after insert, clues/title/accepts/
-- author_id can never change. Only `status` and `daily_eligible` are mutable
-- (moderation + curation), and those are admin/service-role only.
create index on puzzles (source, status) where status = 'published';
create index on puzzles using gin (detail_tags);   -- collision checks
```

**Why immutable:** stats accumulate against a frozen record. Nobody can publish a
hard puzzle, earn a good maker score, then swap in a giveaway. It also means the
write path is pure `INSERT` — no row is ever contended by two authors, no edit
conflicts, no locking. Adding clues genuinely is the easy part.

### 1.2 `plays` — append-only event log (this is the counter fix — see §3)

```sql
create table plays (
  id         bigint generated always as identity primary key,
  puzzle_id  bigint not null references puzzles(id),
  user_id    uuid   not null references users(id),
  outcome    text   not null,        -- 'solved_2' | 'solved_3' | 'missed'
  points     int    not null,        -- awarded this play (incl. streak bonus)
  played_at  timestamptz not null default now()
);
create index on plays (puzzle_id, played_at);
create index on plays (user_id, played_at);
create unique index on plays (user_id, puzzle_id);  -- one scored play per puzzle/user
```

Every play is an **INSERT**, never an UPDATE of a shared row. Inserts don't fight
each other — this is what lets 50k people play the same daily in an hour without a
hotspot. The unique index also answers "has this user played this puzzle?" and
prevents farming the same puzzle for points.

### 1.3 `puzzle_stats` — rolled-up counters (derived, not authoritative)

```sql
create table puzzle_stats (
  puzzle_id   bigint primary key references puzzles(id),
  plays       int not null default 0,
  solved_2    int not null default 0,
  solved_3    int not null default 0,
  missed      int not null default 0,
  solve_rate  numeric generated always as (
                case when plays = 0 then null
                     else (solved_2 + solved_3)::numeric / plays end) stored,
  updated_at  timestamptz not null default now()
);
```

This is a **cache** computed from `plays` by a rollup job (§3). If it ever drifts,
it's rebuildable from the event log. `solve_rate` is the number the maker economy
and difficulty tiering read.

### 1.4 `users`, `user_scores`, `daily_results`

```sql
create table users (
  id         uuid primary key default auth.uid(),  -- Supabase Auth
  handle     text unique not null,
  created_at timestamptz not null default now()
);

-- rolled-up leaderboard totals (derived; see §5). Avoids scanning plays live.
create table user_scores (
  user_id      uuid primary key references users(id),
  play_points  bigint not null default 0,   -- from solving
  maker_points bigint not null default 0,   -- from puzzles landing in the band
  overall      bigint generated always as (play_points + maker_points) stored,
  films_solved int not null default 0,
  day_streak   int not null default 0,
  updated_at   timestamptz not null default now()
);

-- per-user daily record: streak logic + "today's rank"
create table daily_results (
  user_id   uuid not null references users(id),
  play_date date not null,
  outcome   text not null,
  points    int  not null,
  primary key (user_id, play_date)
);
```

### 1.5 `reports` — moderation signal

```sql
create table reports (
  id         bigint generated always as identity primary key,
  puzzle_id  bigint not null references puzzles(id),
  reporter   uuid   not null references users(id),
  reason     text   not null,   -- 'unsolvable' | 'offensive' | 'duplicate' | 'wrong'
  created_at timestamptz not null default now(),
  unique (puzzle_id, reporter)  -- one report per user per puzzle
);
```

---

## 2. The publish path (instant-to-community)

A user hits **Publish**. Before the row is written, gates run (fast, synchronous,
in an Edge Function):

1. **Shape check** — exactly 3 clues, each 1–2 words, title resolves to a real film.
2. **No title words / no obvious poster-moment** (reuse the clue-workflow rules).
3. **Collision check** — intersect `detail_tags` against the tag index; must resolve
   to exactly one film. If >1, block and ask the author to swap the weakest clue.
4. **Banned-content filter** — slur/again-list check on clues + title.
5. **Near-duplicate check** — same film + highly similar clue set already exists?
   Warn (don't hard-block; multiple takes on one film are fine).

Pass all → `INSERT ... status='published', source='user', daily_eligible=false`.
It's **immediately live in endless/community play**. It is **not** daily-eligible —
that flag is only ever set by a curator/editor (§4).

**Post-hoc safety net (reports):** a background check flips `status='flagged'` (hides
it from serving) when reports cross a threshold, e.g.
`reports >= 5 AND reports::float / plays > 0.1`. Flagged puzzles drop out of rotation
pending review; an admin sets `removed` or restores `published`. Because puzzles are
immutable, "removing" is just a status flip — the row and its attribution survive.

> This is the safety model: **instant reach, but bounded** — auto-gates before,
> report-driven flagging after, and the daily walled off entirely.

---

## 3. LANDMINE #1 — counter hotspots (the real scaling risk)

**The trap:** `UPDATE puzzle_stats SET plays = plays + 1 WHERE puzzle_id = X` on
every play. A viral daily = tens of thousands of writes to **one row**, which
Postgres serializes — they queue behind a row lock and latency climbs.

**The solution: append + roll up.** Plays are already INSERTs into `plays` (§1.2),
which never contend. A scheduled job aggregates deltas into `puzzle_stats`:

```sql
-- runs every ~2 min via pg_cron / Supabase scheduled Edge Function
insert into puzzle_stats (puzzle_id, plays, solved_2, solved_3, missed)
select puzzle_id,
       count(*),
       count(*) filter (where outcome = 'solved_2'),
       count(*) filter (where outcome = 'solved_3'),
       count(*) filter (where outcome = 'missed')
from plays
where played_at >= now() - interval '3 minutes'   -- overlap window; idempotent upsert
group by puzzle_id
on conflict (puzzle_id) do update set
  plays    = puzzle_stats.plays    + excluded.plays,
  solved_2 = puzzle_stats.solved_2 + excluded.solved_2,
  solved_3 = puzzle_stats.solved_3 + excluded.solved_3,
  missed   = puzzle_stats.missed   + excluded.missed,
  updated_at = now();
```

Stats lag reality by a couple minutes — completely fine for solve-rate/maker
scoring. The event log stays the source of truth, so stats are always rebuildable.

**Start-simple option:** at low volume, a plain atomic `plays = plays + 1` is fine
(Postgres handles ~hundreds/sec on a row). Ship that first; switch to the rollup
when a single puzzle's write rate warrants it. The event log makes the migration
free — the data's already there.

---

## 4. LANDMINE #2 — daily-puzzle integrity (a safety issue, not just perf)

**The trap:** picking "today's daily" with a live query over all user puzzles hands
strangers the power to make the whole world's shared puzzle offensive or unsolvable.

**The solution: a curated schedule, pre-locked, drawn only from an eligible pool.**

```sql
create table daily_schedule (
  play_date  date primary key,
  puzzle_id  bigint not null references puzzles(id),
  locked     boolean not null default true
);
```

- Only puzzles with `daily_eligible = true` can be scheduled. That flag is set **by
  an editor/curator** (or an automated promoter that requires a clean track record:
  official source, or a user puzzle that's been played N times with solve_rate in
  band and zero upheld reports).
- The schedule is filled **days ahead** and locked. "Today's daily" is a single
  primary-key lookup: `select puzzle_id from daily_schedule where play_date = today`.
  No scan, no live exposure to the firehose of new content.
- Endless play pulls freely from the whole `published` community deck; the daily is
  the walled garden. **Keeping these two serving paths separate is the single most
  important decision in this doc.**

---

## 5. Read paths (how each screen queries)

| Screen | Query | Cost control |
|---|---|---|
| **Daily** | `daily_schedule` PK lookup → `puzzles` PK lookup | O(1), trivially cacheable/CDN-able (same for everyone) |
| **Endless Play** | next unseen `published` puzzle for this user | §6 |
| **Ranks** | top N from `user_scores` (+ time-windowed variant) | pre-aggregated, never scans `plays` |
| **Profile / My Clues** | `puzzles WHERE author_id = me` + their `puzzle_stats` | indexed on `author_id` |

**Leaderboards never scan the event log.** `user_scores` is maintained by the same
rollup job that updates puzzle stats (award play points on each play; recompute maker
points when a puzzle's solve_rate moves). Weekly boards = a windowed aggregate table
(`user_scores_weekly (user_id, week, ...)`) refreshed on the same cadence.

**Maker points** are recomputed, not incremented, because they depend on `solve_rate`
landing in the 50–70% band (CLAUDE.md §3) — a puzzle can move *out* of the band as it
gets more plays. Rule of thumb: reward peaks in-band, decays toward the giveaway
(too-easy) and unfair (too-hard) ends, with a bonus weight for solves on clue 2.

---

## 6. LANDMINE #3 — "already seen" serving at scale

Endless play must serve puzzles a user hasn't done. `plays` has the seen-set
(`unique (user_id, puzzle_id)`), but `... WHERE puzzle_id NOT IN (huge set)` degrades
as the deck grows to tens of thousands.

**Practical approach:**
- **Small deck (launch):** `NOT IN (select puzzle_id from plays where user_id = me)`
  with a `LIMIT`/random sample is fine.
- **Large deck:** give each user a deterministic shuffle seeded by `user_id`, and
  keep a per-user **cursor** (how far through their personal ordering they are).
  Serving = "next K after the cursor," skipping any flagged/removed. O(1)-ish, no big
  anti-join. New published puzzles get folded in on a periodic reshuffle of the tail.
- Community pool is filtered to `status='published'` at serve time so flagged content
  disappears instantly.

---

## 7. Supabase specifics

- **RLS (row-level security) on everything.** `puzzles`: anyone can read
  `status='published'`; INSERT allowed for authed users with `author_id = auth.uid()`
  and `source='user'`; UPDATE denied to all but service-role (enforces immutability +
  keeps `status`/`daily_eligible` admin-only). `plays`: a user may INSERT their own
  rows only. `user_scores`/`puzzle_stats`: read-only to clients, written by the
  service-role rollup job.
- **Rollup jobs:** `pg_cron` or scheduled Edge Functions on a ~2-min cadence.
- **Publish gates + collision check:** an Edge Function (service-role) so the rules
  can't be bypassed by a client writing directly.
- **Daily is cacheable at the edge** — it's identical for all users, so it can sit on
  a CDN with a midnight-UTC (or per-timezone) invalidation.

---

## 8. Bottom line

| Concern | Verdict |
|---|---|
| Individuals adding clues | **Non-issue** — immutable append-only INSERTs, zero contention |
| Counters on hot puzzles | **Real** — solved by append-log + rollup (§3) |
| Daily puzzle integrity | **Real + safety-critical** — curated eligible pool, pre-locked (§4) |
| "Already seen" at scale | **Real, well-trodden** — per-user cursor over a seeded shuffle (§6) |
| Spam / quality | **Governance, not DB** — pre-gates + report-driven flagging (§2) |

The counterintuitive headline: *the additions are trivial; it's the reads, the
counters, and keeping the daily safe from the crowd that need real design* — and all
three have standard, known solutions above.

---

## 9. Start-simple sequencing (don't over-build day one)

1. `users`, `puzzles`, `plays` + the publish gates + collision check. Endless play
   works; makers can publish. Use plain atomic counters.
2. `daily_schedule` + a curated `daily_eligible` pool. Daily goes live, walled off.
3. Swap atomic counters → append+rollup once any single puzzle is hot.
4. `user_scores` rollup + leaderboard reads. Ranks go live.
5. `reports` + flagging + a moderation view. Governance hardens.
6. Per-user shuffle cursor when the deck outgrows `NOT IN`.
```
