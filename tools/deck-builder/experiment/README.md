# Blind Clue Lab

A blind A/B experiment to learn **what makes a good three-clue puzzle** — by data,
not by argument. We assemble each movie's clues under one of **20 secret
strategies**, you play and rate them without knowing which is which, and the
analysis tells us which strategies you actually liked.

Same research pipeline as the deck-builder (real sources: fan wikis, IMDb,
ScreenRant, Reddit via Gemini + Google Search). Only the **assembly rule** varies.

## The flow

```powershell
cd "c:\Quiz App\tools\deck-builder\experiment"
..\set-key.ps1 -Persist        # once, if you haven't already (Gemini key)
.\gen-experiment.ps1           # generate 80 puzzles (20 strategies x 4 movies) — ~$8
.\play.ps1                     # opens the web app; play + rate each puzzle blind
.\analyze.ps1                  # leaderboard: which secret strategy rated best
```

`gen` caches research per movie, so re-running to tweak strategies only repeats the
cheap assembly call (`-Force` to re-research). `-Per 2` halves the cost (40 puzzles).

## How it stays blind / honest

- The browser is sent **only the clues** — never the title (until the round ends)
  and **never the strategy id**.
- The forgiving matcher runs **server-side** (`matcher.ts`, ported from CLAUDE.md §4).
- Ratings persist to `ratings.json` **server-side** (no browser storage — project rule).
- Play order is shuffled so it doesn't correlate with strategy.
- One strategy per movie: once you've solved a film, a second clue-set for it would
  no longer be a blind solve.

## You rate (after each puzzle)

- **1–5 stars** — "how good was this clue set?"
- Optional tags — **Too Easy / Too Hard / Unfair / Loved It** — the *why* behind a score.
- Your solve outcome (on clue 2 / on clue 3 / missed) is recorded automatically.

## The 20 strategies (secret during play)

Defined in `src/strategies.ts` — spectrum from our current tight-connection rule,
through deliberately-unrelated pairs, three-unrelated-things, single-dimension
(characters / objects / settings / quotes / emotions), difficulty-curve variants
(pure ramp, all-oblique, all-iconic, inverse), and structural twists (misdirection,
poster-moment closer, act-confined, symbols, numbers). Don't read it before playing
if you want to stay unbiased.

## Files

| file | role |
|---|---|
| `src/strategies.ts` | the 20 secret strategies (name/hypothesis are analysis-only) |
| `src/gen-experiment.ts` | research + assemble each movie under its assigned strategy |
| `src/assemble.ts` | strategy-driven assembly call (safety-only filter) |
| `src/server.ts` | blind play+rate server (clues out, ratings in) |
| `public/index.html` | the play/rate UI |
| `src/analyze.ts` | leaderboard by hidden strategy |
| `src/solve-test.ts` | blind LLM solver vs. your outcomes (validates the deck-builder's difficulty gate) |
| `puzzles.json` | generated deck (full records incl. title+strategy — server-only) |
| `ratings.json` | your ratings (created as you play) |

`.\solve-test.ps1 [-Persona casual|expert] [-Round roundN] [-Model id]` replays a
round with the blind solver (`../src/solver.ts`) and cross-tabulates against your
human outcomes; results cache to `solver-<persona>.json` next to the round's
puzzles.

Run `npm test` for the matcher + strategy-set unit tests.
