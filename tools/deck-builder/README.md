# Triple Feature — Deck Builder

Offline clue-generation pipeline. Researches films with the **Gemini API** (Google
Search grounding) and emits a validated `movies.json` for the app. This is the
implemented version of [`clue-research-workflow.md`](../../clue-research-workflow.md).

## What it does (per film)

1. **Research call** (`researchFilm`) — uses Google Search grounding through Stages
   1–3: harvest 10–20 memorable details from the fan-detail layer, score salience
   (cross-source frequency), obliqueness, and **accessibility** (nameable by a
   normal player), and flag giveaways / spoilers / **film-specific proper nouns**.
   Each detail lists the **sources** it was actually seen in. Facts are reworded,
   never copied (copyright rule). Gemini runs the search loop server-side in one
   call; a follow-up call returns the structured object.
2. **Quality gates** (`filters.ts`, enforced in CODE not model judgment) — every
   detail must clear ALL of: not a giveaway, not a spoiler, not a film-specific
   proper noun (bans "Amity Island"; keeps real-world "Twinkie"/"FedEx"),
   `accessibility ≥ 3` (bans jargon like "dolly zoom"), and `salience ≥ 3` seen in
   `≥ 2` sources (bans single-source obscurities). Tunable via `MIN_*` env vars.
3. **Assembly call** (`assembleTriple`) — Stages 4 & 6: from the gated pool, picks
   the weakest→strongest triple (clue 3 = the most accessible closer, e.g. "bigger
   boat"), accepts, difficulty, and canonical tags, via structured JSON output.
4. **Blind-solver gate** (`solver.ts`) — a difficulty floor, validated against the
   round-3 human ratings: the model plays the puzzle blind (clues 1+2, guess; clue
   3, guess) with the game's forgiving matcher. If even a strong film-buff model
   misses, no human will solve it — the triple is re-assembled once with concrete
   feedback ("your set was too hard, strengthen clue 3"), and flagged
   (`solver_outcome: "missed"`) if it still fails. NOTE the asymmetry: solver-missed
   reliably means too-hard, but solver-solved does NOT mean human-gettable (the
   model solved 80% of a deck a human solved 25% of). Disable with `DECK_SOLVER=off`;
   retries via `SOLVER_RETRIES` (default 1). Adds 1–2 cheap non-search calls/film.
5. **Collision check** (`collision.ts`) — Stage 5: tag-and-intersect across the
   whole deck. If a triple resolves to >1 film it's reported (re-run `--force` to
   swap the weakest clue).

Model defaults to `gemini-2.5-pro`. Only `gemini.ts` + `schema.ts` are
provider-specific; `prompts.ts`, `types.ts`, `collision.ts`, and the CLI are
portable to another model.

## Setup

```bash
cd "tools/deck-builder"
npm install
cp .env.example .env        # add your GEMINI_API_KEY (https://aistudio.google.com/apikey)
```

## Run

```bash
# Smoke test on the 5 example films:
npm run deck -- --input films.example.json --output out/movies.json --limit 5

# Full build with a real film list (array of titles or {title, accepts}):
npm run deck -- --input films.json --output out/movies.json --concurrency 3

# Re-build everything (ignore existing results):
npm run deck -- --input films.json --force

# Stage-5 check on an existing deck (no API calls):
npm run collide -- out/movies.json
```

Output is **resumable**: results are saved after each film, and a re-run skips any
film already marked `researched: true` (unless `--force`).

### Flags
| flag | default | meaning |
|---|---|---|
| `--input` | `films.json` | film list (JSON array of strings or `{title, id?, accepts?}`) |
| `--output` | `out/movies.json` | deck output path |
| `--model` | `gemini-2.5-pro` | model id |
| `--concurrency` | `3` | films researched in parallel |
| `--limit N` | — | only process the first N films |
| `--force` | off | rebuild films already done |

### Quality-gate env vars (defaults target the main deck)
| var | default | meaning |
|---|---|---|
| `MIN_SALIENCE` | `3` | min cross-source frequency score (1–5) |
| `MIN_ACCESSIBILITY` | `3` | min "nameable by a normal player" score (1–5); bans jargon |
| `MIN_SOURCES` | `2` | min independent sources a detail must appear in |

Lower these (e.g. `MIN_ACCESSIBILITY=1`) for an expert/deep-cut build that *keeps*
clues like "dolly zoom". `npm run test:filters` covers the gate logic.

### Solver-gate env vars
| var | default | meaning |
|---|---|---|
| `DECK_SOLVER` | `on` | `off` skips the blind-solver difficulty gate |
| `SOLVER_RETRIES` | `1` | re-assembly attempts when the solver misses |

`npm run test:solver` covers the solver's outcome logic (scripted fake client, no
API calls). To validate the solver against human ratings, see
`experiment/solve-test.ps1`.

## Output shape

Matches the app schema in `CLAUDE.md` §4, plus pipeline metadata
(`detail_tags`, `detail_sources`, `solve_rate`) the app safely ignores:

```json
{
  "id": 17, "title": "Ghostbusters",
  "clues": ["Library", "Twinkie", "Marshmallow"],
  "accepts": [], "difficulty": "medium", "researched": true,
  "detail_tags": ["library", "twinkie", "marshmallow", "proton pack", "ecto-1"],
  "detail_sources": ["fandom.com", "screenrant.com"],
  "solve_rate": null
}
```

## Notes / limits

- Google Search grounding and a forced response schema can't be combined in one
  call, so research runs grounded first, then a follow-up call returns the
  structured object (Gemini handles the search loop server-side).
- Structured output uses `responseJsonSchema` (standard JSON Schema). `gemini.ts`
  strips `additionalProperties` before sending; if it ever errors, fall back to
  Gemini's `responseSchema` (OpenAPI subset / `Type` enum).
- **Flex service tier is on by default** (`serviceTier: "flex"`) — ~50% off vs
  standard, in exchange for variable latency (fine for an offline batch build).
  Set `DECK_TIER=standard` to opt out. Thinking is left uncapped for quality.
- Collision re-rolling is currently manual (`--force` re-runs assembly with the same
  pool). A future pass can feed `avoidTags` automatically (the hook exists in
  `assembleTriple`).
- This same core (`researchFilm` + `assembleTriple` + `findCollisions`) is what the
  in-app maker-assist will call later.
