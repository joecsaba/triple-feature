# CLAUDE.md — Triple Feature (working title)

This file orients Claude Code on this project. Read it fully before writing code.
Working title is **Triple Feature** — a placeholder. Do not ship under any name
containing "Guess the Movie"; that category is saturated and undiscoverable.

---

## 1. What we're building

A mobile movie-guessing game with one distinctive twist: every puzzle is **three
short text clues that converge on a single film**. The clues are words, not
images — which keeps the game legally clean (no studio stills or posters) and is
the core differentiator versus everything currently on the App Store and Google
Play.

Two pillars:
- **Curated daily + endless play** from a library of authored puzzles.
- **A clue-maker economy** — players write their own three-clue puzzles and earn
  points when others solve them well.

### The core loop (this is exact — implement it precisely)
1. Player is shown **clue 1 and clue 2** (each one or two words).
2. Player submits a guess.
   - **Correct → 100 points** (plus streak bonus). Round ends.
   - **Wrong →** clue 3 is revealed.
3. Player submits a second guess.
   - **Correct → 50 points** (plus streak bonus). Round ends.
   - **Wrong → 0 points.** Answer is revealed. Round ends.
4. Players may voluntarily unlock clue 3 before guessing (this caps the round at
   50 points — same as a wrong first guess).

Streak bonus: +10 points per consecutive solved round (resets to 0 on a miss).
All scoring values live in one config module (`game/scoring.ts`) — never hardcode
them in components.

---

## 2. The clue design philosophy (the soul of the game — protect it)

A clue set is THREE words/phrases (each 1–2 words) that pass four tests:

1. **Broad alone.** Each word, by itself, fits dozens of films. ("Library,"
   "Twinkie," "Marshmallow" each fit many movies.)
2. **Specific together.** The three together resolve to exactly ONE film.
   (Library + Twinkie + Marshmallow → only *Ghostbusters*.)
3. **Never the poster moment.** Do not use the single most iconic word. "Shark"
   for *Jaws*, "Lightsaber" for *Star Wars*, "Raptor" for *Jurassic Park* end the
   game instantly. Name the third or fourth thing a viewer remembers.
4. **Ordered weakest → strongest.** Clue 1 is most ambiguous; clue 3, combined
   with the first two, snaps it into focus.

The target solve rate for a good puzzle is **50–70%**. This "makes you think but
is gettable" band is the whole point. When generating, validating, or surfacing
clues anywhere in the app, enforce this philosophy. The authoritative process for
producing and checking clues is in `clue-research-workflow.md` — treat it as the
source of truth for content quality.

---

## 3. The maker economy (a non-obvious rule — get this right)

When a player authors a puzzle, reward them based on **how well it lands, not
just whether it's solved.**

- Reward puzzles whose solve rate sits in the **50–70%** band.
- Bonus weight for solves on clue 2 (vs clue 3) — rewards elegant difficulty.
- Withhold/penalize reward for puzzles solved ~always (lazy giveaways) or
  ~never (unfair/obscure).

Rewarding "guessed correctly" alone incentivizes dead-giveaway clues — the
opposite of the game's intent. Do not implement the naive version.

---

## 4. Content & data

- **`movies.json`** — seed library of 100 authored puzzles. This is the initial
  deck. Load it into the database on first run / via a seed script.
- **`clue-research-workflow.md`** — the pipeline for sourcing, authoring, and
  validating clues (detail harvesting → salience ranking → obliqueness filter →
  triple assembly → collision check → fairness calibration). Use it when building
  any clue-generation or maker-assist feature.

### Puzzle JSON schema (matches `movies.json`)
```json
{
  "id": 17,
  "title": "Ghostbusters",
  "clues": ["Library", "Twinkie", "Marshmallow"],
  "accepts": ["ghost busters"],
  "difficulty": "easy | medium | hard",
  "researched": true
}
```
At the DB level, extend this with: `source` (official|user), `author_id`,
`status` (draft|published|flagged|rejected), `detail_tags` (string[], used for the
collision index), and aggregate stats (`plays`, `solved_on_2`, `solved_on_3`,
`missed`, `solve_rate`).

### Collision check (required before any user puzzle is published)
A puzzle must resolve to exactly one film. On submission, intersect the puzzle's
`detail_tags` against the tagged-film index; if more than one film matches all
three, block publish and prompt the author to swap the weakest clue. See the
workflow doc §6 for the algorithm. This matters more as clues get more oblique.

### Answer matching (forgiving — port from the prototype)
Guesses must match leniently. Normalize then fuzzy-compare against `title` + every
entry in `accepts`:
- `normalize(s)`: lowercase → strip punctuation → strip a leading article
  ("the/a/an") → collapse whitespace → trim.
- Accept if normalized strings are equal, OR Levenshtein distance ≤ tolerance
  (tolerance 1 for short candidates ≤4 chars, else 2).
Reference implementation exists in the prototype (`isMatch`, `norm`, `lev`).

---

## 5. Existing prototype (source of truth for the play loop)

`TripleFeature.jsx` is a working single-file React prototype of the play loop,
scoring, streaks, results screen, forgiving matcher, and a basic clue-maker
screen. It is the behavioral spec for the core game. Port its logic faithfully;
rebuild its UI natively for mobile rather than copying the web styling verbatim.

---

## 6. Scope & feature priorities (grounded in market research)

Priorities below come from researching daily-puzzle psychology (Wordle/Framed) and
the App Store / Google Play reviews of existing movie-quiz and trivia apps. Each
item notes *why* it matters. Build v1 first and keep it shippable at every step.

### v1 (MVP) — the core loop, done cleanly
- **Endless play** over the seed library (shuffle, the exact core loop in §1).
- Streaks + an end-of-session results summary. *Streaks drive daily return via
  loss-aversion (the Duolingo effect); they are low-cost and high-impact.*
- Local profile and best-score tracking.
- **Clean, fast, ad-light UI.** No coin gates, no letter-reveal hints, no
  pay-to-continue — clues are the puzzle. *This is a deliberate differentiator;
  the #1 complaint about incumbents is ad spam and coin walls (see Anti-features).*
- Forgiving answer matching (§4) so near-misses and spelling don't punish players.

### v2 — the growth engine + the maker economy
- **Daily puzzle.** One shared film per day for everyone, resets every 24h. *This
  is the single highest-leverage feature: a shared once-a-day puzzle creates
  community ("we're all solving the same thing") and is what made Wordle/Framed
  spread. Keep it to one a day — scarcity is the point, not a limitation.*
- **Spoiler-free share card.** A copy/share result that encodes the outcome
  (solved on clue 2, clue 3, or missed) WITHOUT revealing the film — e.g. a small
  emoji/grid pattern. *The shareable, spoiler-free result is the actual viral loop;
  treat it as a core feature, not an afterthought.*
- **Archive / catch-up.** Let players play past daily puzzles they missed.
  *Directly requested in this genre; protects streak-driven engagement.*
- **Clue maker.** Authoring flow with the 1–2-word constraint, broad→specific
  guidance, live collision check (§4), and the sweet-spot maker scoring (§3).
- **Custom decks + friend challenge.** Let a maker bundle puzzles into a deck and
  send it to a friend via a share link. *"Make a pack, send it to a friend" is a
  proven loop in party/word games and is your UGC feature with a built-in hook.*
- Accounts + global/friends leaderboards.

### v3+ — depth & social
- Difficulty selection and **genre/decade packs.** *A fair difficulty ramp and
  clearly-labeled difficulty are repeatedly rewarded; obscurity-to-force-spending
  is repeatedly punished.*
- Head-to-head / multiplayer (same-device and online), achievements.
- Moderation queue + reporting for user puzzles; maker-assist that surfaces a
  ranked detail pool (from the workflow pipeline) while authoring.

### Self-determination checklist (why this retains)
Good daily games satisfy three needs — design every feature to serve at least one:
**autonomy** (play when you want), **relatedness** (share / compete with friends),
**competence** (a visibly improving streak/score). If a feature serves none, cut it.

---

## 7. Recommended stack (CONFIRM BEFORE SCAFFOLDING)

Chosen for cross-platform reach (both stores), reuse of the React prototype, and
fast solo iteration. Swap if the user prefers native Swift/Kotlin or Flutter.

- **Client:** Expo (React Native) + TypeScript. Expo Router for navigation.
- **State:** lightweight (Zustand or React context) — no heavy boilerplate.
- **Backend:** Supabase (Postgres + Auth + Edge Functions). Handles puzzles,
  users, plays, daily selection, leaderboards, and UGC submissions.
- **Local cache:** the seed deck ships in-app so v1 plays fully offline.

> Do NOT use browser storage APIs in any web build. Persist via the backend or
> native storage.

### Suggested structure
```
/src
  /screens      Home, Play, Result, Create, Daily, Leaderboard, Profile
  /components   reusable UI (ClueCard, GuessInput, ScoreBar, ...)
  /game         scoring.ts, matcher.ts, types.ts   (pure, unit-tested logic)
  /data         seed loader (reads movies.json), deck utilities
  /lib          supabase client, api wrappers
/assets
/supabase       migrations, edge functions, seed
movies.json
clue-research-workflow.md
CLAUDE.md
```

### Commands (update once stack is confirmed)
- Dev: `npx expo start`
- Test: `npm test`  (game logic in `/game` must have unit tests)
- Lint/format: `npm run lint` / Prettier
- Store builds: EAS (`eas build`)

---

## 8. Competitive context (so we don't drift into a clone)

The crowded store category is image/poster/emoji/scrambled-letter quizzes with
letter-reveal hints — a different game. The closest *conceptual* rival is **Framed**
(web, daily, reveals more movie stills after each wrong guess) — same escalation
and daily-share loop, but visual. Our differentiation, and what we must not dilute:
- **Text clues, not copyrighted images** (legally clean, uniquely ours).
- **A user-generated clue economy** (nobody in this space has one).
- **Daily shared puzzle applied to authored word-clues** (the Framed loop, our way).

Study Framed's daily/share/streak mechanics; do not reproduce its visual format.

---

## 9. Guardrails & conventions

- **Copyright:** clues are original authored text. Never scrape or embed studio
  stills, posters, clips, or verbatim trivia text. Store *facts*, reworded.
- **Keep game logic pure and tested.** `scoring.ts` and `matcher.ts` are
  deterministic modules with unit tests; UI never reimplements rules.
- **Config over magic numbers.** Scoring values, streak bonus, solve-rate band,
  and match tolerances live in config.
- **Accessibility & speed:** the loop must feel instant; large tap targets;
  the guess input submits on Enter/Go.
- **No dark patterns / Anti-features — never ship these.** Every one is a top
  one-star complaint about competing apps in this category:
  - No frequent or unskippable interstitial ads (especially mid-round).
  - No coin/energy gates or pay-to-continue; never block progress behind currency.
  - No letter-reveal/spelling hints — the clue is the puzzle, not the spelling.
  - Answers must be correct and never visible in the prompt; avoid repeated
    answers that let players win by elimination.
  - Don't end a session on a single miss — the reel rolls to the next film.
  - Don't use obscurity to force spending; keep difficulty fair (see §6 ramp).
  - "Clean and free of ad spam" is itself a marketable feature — lean into it.

---

## 10. Open decisions (resolve with the user)
- App name + branding (placeholder: Triple Feature).
- Monetization model (deferred; keep v1 clean).

### Resolved
- **Backend: Supabase**, confirmed (managed Postgres + Auth + storage + edge
  functions). See `BACKEND.md` for the full data architecture.
- **Cloud from day one** — accounts, daily puzzle, UGC, and leaderboards are live
  at launch (not deferred). But the app stays **offline-tolerant**: the seed deck
  ships bundled on-device and local state (best score, seen, settings) uses native
  storage (MMKV/AsyncStorage — never browser storage), so the app opens instantly
  and plays offline even with cloud enabled. Cloud = identity, daily, UGC,
  leaderboards, cross-device sync; device = fast local play.
- **Storage model:** one Supabase project serves iOS/Android/web over the same
  HTTPS API — a single cloud source of truth, three clients (this is what enables
  cross-device streaks/sync). Seed deck bundled in-app; hot/shared data in Postgres.
