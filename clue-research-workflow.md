# Clue Research & Authoring Workflow

A repeatable process for sourcing, building, and validating clue sets for the
three-word movie game. The goal is to replace one-off guessing with a pipeline
that pulls from *what audiences actually remember and discuss*, then proves each
puzzle is fair and unique before it ships.

---

## 1. The quality bar

A finished clue set is three words (each one or two words) that satisfy four tests:

1. **Broad alone.** Each word, by itself, plausibly belongs to dozens of films.
   "Library," "Twinkie," and "Marshmallow" each fit many movies.
2. **Specific together.** The intersection of all three resolves to exactly one
   film. Library + Twinkie + Marshmallow can only be *Ghostbusters*.
3. **Not the poster moment.** Never use the single most iconic word. "Shark" for
   *Jaws*, "Lightsaber" for *Star Wars*, and "Raptor" for *Jurassic Park* end the
   game instantly. Name the third or fourth thing a viewer remembers instead.
4. **Ordered weakest to strongest.** Clue 1 is the most ambiguous; clue 3 is the
   one that, combined with the first two, snaps it into focus.

Target solve rate: roughly **50-70%**. Below that the puzzle is unfair; above it,
it's too easy. This number is what the scoring economy should reward (see §7).

---

## 2. Stage 0 — Film selection

Clues are only fair if the player has seen, or culturally absorbed, the film.
Build the candidate list from recognizability signals, not personal taste:

- Highest-grossing and most-rewatched lists by decade and region.
- "Most rewatched," "comfort movie," and "everyone has seen" roundups.
- Streaming most-watched charts.

Tag each candidate with an estimated recognizability tier. Save the obscure but
beloved titles for a separate "deep cut" mode rather than the main deck.

---

## 3. Stage 1 — Detail harvesting

For each film, gather a pool of 10-20 candidate details. The richest sources are
the places where fans catalogue what stuck with them, not plot summaries:

- **Fan wikis (Fandom):** per-object and per-scene pages (e.g. a wiki page just
  for the Bone Organ in *The Goonies*).
- **TV Tropes:** the *Funny*, *Awesome*, and *Memorable* sub-pages list the
  moments audiences single out.
- **"Details you missed / only noticed" listicles:** ScreenRant, Mental Floss,
  Insider, BuzzFeed.
- **Subreddit detail threads:** r/movies and film-specific subs ("small detail
  I just noticed").
- **IMDB Trivia and Quotes; quote sites** (Wikiquote, funtrivia quizzes).

Query patterns that work (swap in the title):
- `<film> most memorable scenes fans talk about`
- `<film> small details everyone remembers`
- `<film> iconic moments ranked`
- `<film> trivia things you missed`

A generic search returns marketing and anniversary fluff. The signal lives one
layer down, in the scene-by-scene fan discussion. Always query that layer.

> Copyright note: extract *facts* (a bone organ, a wishing well, a dropped candy
> bar) and reword them. Do not store or paste verbatim trivia text or quotes.

---

## 4. Stage 2 — Salience scoring

Rank the harvested details by how often they recur across independent sources.
Frequency is a direct proxy for fairness:

- Mentioned in nearly every source → safe, gettable, fair to use.
- Mentioned once or never → too obscure; discard or reserve for deep-cut mode.

This step is what makes the clue "tow the line": you are deliberately choosing
details that are memorable enough to be reachable, but not the single obvious one.

---

## 5. Stage 3 — Obliqueness filter

From the salient pool, remove:

- The poster moment / one-word giveaway.
- The film's title words or a near-synonym.
- Major spoilers that ruin a first watch.

Keep details that are individually broad — each should bring many other films to
mind, so no single clue collapses the puzzle.

---

## 6. Stage 4 — Triple assembly & Stage 5 — Collision check

**Assembly:** pick three surviving details that each map to many films alone, and
order them weakest → strongest.

**Collision check (the uniqueness test):** confirm the triple resolves to exactly
one film. Two ways to implement:

- *Tag-and-intersect (preferred at scale):* maintain an index mapping each film to
  its detail tags. For a candidate triple, compute the set of films matching all
  three. If the result set size is 1, it passes. If greater than 1, swap the
  weakest clue and recheck.
- *Query test (manual / small batch):* search `movie with <A> and <B> and <C>` and
  confirm one film dominates.

At high obliqueness, collisions get more likely, so this stage is mandatory, not
optional. It is also the single most valuable thing to automate.

---

## 7. Stage 6 — Fairness calibration

Estimate difficulty at authoring time (easy / medium / hard), then correct it with
real data once the game has players:

- Track solve rate, and the split between solved-on-clue-2 vs. solved-on-clue-3.
- Re-tier any puzzle whose solve rate falls outside ~50-70%.
- Feed difficulty into scoring and matchmaking so a session mixes tiers.

Tie-in to the maker economy: reward a clue author when their puzzle lands *in* the
sweet spot, not merely when it's guessed. Rewarding "guessed correctly" alone
incentivizes easy giveaways; rewarding the target solve band incentivizes the
tightrope the game is built on.

---

## 8. Data schema

Each clue set stored as:

```json
{
  "id": 17,
  "title": "Ghostbusters",
  "clues": ["Library", "Twinkie", "Marshmallow"],
  "accepts": ["ghost busters"],
  "difficulty": "medium",
  "researched": true,
  "detail_sources": ["fandom", "screenrant", "movieweb"],
  "solve_rate": null
}
```

`accepts` holds alternate correct answers for the forgiving matcher (e.g.
"Indiana Jones" for *Raiders of the Lost Ark*). `solve_rate` is filled from live
play and drives re-tiering.

---

## 9. Automation blueprint

To run this as a job rather than by hand:

1. **Candidate feed:** ingest a recognizability-ranked film list (Stage 0).
2. **Retrieval worker:** per film, run the Stage 1 query patterns through a search
   API; fetch and clean the top fan-source pages (respect each site's terms; store
   extracted facts, not raw text).
3. **Extraction + assembly (LLM in the loop):** turn cleaned pages into a tagged
   detail pool, score salience (Stage 2), filter (Stage 3), and propose 2-3
   candidate triples (Stage 4).
4. **Collision service:** run every candidate against the tag-and-intersect index
   (Stage 5). Reject non-unique triples automatically.
5. **Human review queue:** an editor approves, swaps a word, or rejects. Approved
   sets enter the deck; the same pipeline powers the in-app maker assist, which
   surfaces the ranked detail pool to a user authoring their own clue.
6. **Feedback loop:** live solve rates flow back to re-tier and to flag puzzles
   for revision (Stage 6).

---

## 10. Known pitfalls

- **Collisions at high obliqueness** — the harder the clues, the more two films can
  share a triple. Never skip Stage 5.
- **Spoilers** — a great detail can be a twist; filter these for first-watch fairness.
- **Regional recognizability** — a film "everyone has seen" varies by country;
  localize the deck.
- **Recency drift** — newer films lack the settled body of fan discussion older ones
  have; give them time or lean on early-reaction threads.
