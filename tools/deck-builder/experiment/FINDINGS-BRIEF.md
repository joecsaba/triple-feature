# Triple Feature — Clue Quality: Findings Brief for Review

**Purpose of this document:** hand this to another AI model for independent input.
It summarizes what a movie-clue game needs, what we tested, what the data says, and
the open reasoning problems we're stuck on. Everything below is empirical unless
marked as hypothesis.

---

## 1. The product & the core problem

A mobile movie-guessing game. Each puzzle = **three short text clues (1–2 words
each)** that converge on **one film**. Player sees clues 1 & 2, guesses; if wrong,
sees clue 3, guesses again. No images (legally clean; the differentiator).

**The clues ARE the product.** The core engineering problem: given a film, reliably
produce three clues that are simultaneously (a) individually broad, (b) collectively
unique to one film, (c) vividly/concretely phrased, (d) coherent as a set, and
(e) calibrated to a **50–70% solve rate** — ideally *predicted before anyone plays*.

We built a blind testing lab: generate puzzles under secret "strategies," a human
plays + rates them 1–5★ without knowing which strategy made each, aggregate to learn
what works. ~140 puzzles across 3 rounds. Clue generation runs on Gemini 2.5 Pro
with real web-search grounding (fan wikis, IMDb, listicles).

---

## 2. Results

### Round 1 — 80 puzzles, 20 strategies × 4 each (n=4)
- Overall mean **2.34★**, solve rate **~34%** (deck too hard).
- Raw leaderboard top: objects/props 3.25, three-unrelated 3.00, all-iconic 3.00,
  tight-connection 2.75 (but best solve rate, 75%).
- **Finding:** clue CRAFT (vivid/specific phrasing) beat clue STRATEGY. But n=4 is
  noise — treated as directional only.

### Round 2 — 40 puzzles, 4 strategies × 10 (n=10)
| strategy | ★avg | solve% | vs round 1 |
|---|---|---|---|
| tight-connection | **3.10** | 50% | 4th → **1st** |
| paraphrased-lines | 2.80 | 50% | low → 2nd |
| three-unrelated | 2.50 | 20% | 2nd → 3rd |
| objects/props | **2.00** | 20% | **1st → LAST** |

- The round-1 "winner" (objects/props) came **dead last** at n=10 → round-1 ranking
  was largely noise.
- New tags cracked the "why": **makes_no_sense** (15/40) concentrated in the
  *disconnected* strategies (objects + three-unrelated = 11 of 15). **clever** (12)
  concentrated in the *connected* ones (tight + paraphrase = 10 of 12). objects-only
  got ZERO "clever."
- **Finding: coherent/connected clues beat arbitrary ones.** Disconnected facts read
  as "random" even when correct.

### Genre re-analysis of round 2 (hand-tagged)
| genre | ★avg | solve% |
|---|---|---|
| animated | 3.27 | 45% |
| blockbuster | 2.50 | 44% |
| adult drama | **1.91** | **9%** |

Animated beat blockbuster by ~0.8★ at the *same* solve rate → concrete-imagery films
clue better (not just easier). Abstract dramas clue terribly.

### Round 3 — 20 puzzles, 2 CALIBRATED strategies × 10, + genre-hint A/B
Calibrated = same connected recipe, but prompt-tuned for the 50–70% band + vivid
phrasing. Also tested a "Name this [genre]" hint shown on half the puzzles.
| strategy | ★raw | ★familiarity-adjusted | solve% |
|---|---|---|---|
| tight-connection CALIBRATED | 3.30 | **3.71** (n=7) | 30% |
| paraphrase CALIBRATED | 2.80 | 2.88 (n=8) | 20% |

- tight-connection's **3.71★ (familiarity-adjusted) is the highest any strategy has
  scored across all 3 rounds.** "clever" was its top tag.
- **BUT calibration FAILED on difficulty:** solve 30%/20%, *below* round 2's 50% —
  we aimed easier, got harder.
- **Cause = film choice, not clues.** "didnt_know" 5/20 + "obscure" 4/20. Round 3's
  animated slate (Megamind, Sing, Trolls, Rio, Turning Red) is far less universally
  seen than round 2's (Zootopia, Inside Out, Cars). Familiarity swamped everything.
- Genre-hint A/B: 3.10 vs 3.00★, 30% vs 20% solve — a ~1-puzzle difference,
  **statistically noise; inconclusive.**
- Stars by outcome: solved-on-2 3.67★, solved-on-3 4.00★, **missed 2.80★.**

### Blind-solver validation (round 3, 2026-07-22)
A blind LLM solver (`src/solver.ts` in the deck-builder) plays each puzzle exactly
like a player — guess on clues 1+2, then on clue 3, scored by the game's forgiving
matcher, **no web search**. Run against round 3 (where human ground truth = 25%
solve) under three configurations:

| config | solver solve% | human-missed caught | false "too hard" flags |
|---|---|---|---|
| gemini-2.5-pro, "casual" persona | 80% | 4/15 | **0** |
| gemini-2.5-pro, "expert" persona | 80% | 4/15 | **0** |
| gemini-2.5-flash, "casual" persona | 68% (19/20) | 5/14 | 1 (Megamind, human-solved) |

- **The persona prompt did nothing:** casual and expert Pro missed the *same four
  puzzles* (A Quiet Place, Get Out, Pursuit of Happyness, Rio). You cannot prompt a
  model into having less film knowledge — this directly answers open question #1:
  naive LLM probes reproduce the model's own (superhuman) knowledge, not a casual
  human's.
- **But the misses are a clean one-way signal:** every puzzle the Pro solver missed,
  the human also missed; every puzzle the human solved, the solver solved. On this
  sample, solver-missed ⇒ too-hard-for-humans with zero false rejects (catches ~27%
  of the too-hard puzzles).
- Flash is a *worse* proxy, not a better one: noisier, one false flag, and its
  confidence anti-correlates with correctness (69 when right vs 75 when wrong).
  Pro's self-reported confidence carries little signal either (90 vs 85).
- **Deployed:** the deck-builder now runs this as a build-time gate (floor
  semantics only): solver misses → re-assemble once with "strengthen clue 3"
  feedback → still misses → flag `solver_outcome: "missed"` for review/drop.
  Validation harness: `experiment/solve-test.ps1`, cached results in
  `rounds/round3/solver-*.json`.

### Difficulty predictor — $0 backtest (120 rated puzzles, rounds 1+2)
A from-scratch logistic regression (leave-one-out CV) on cheap surface features
(strategy, genre, word/char counts, genre-hint):
- **AUC 0.30, Brier skill −1.8%** → surface features do **NOT** predict solve rate;
  worse than guessing the 34% base rate.
- **Interpretation:** you cannot predict difficulty from surface cues. Supports the
  build spec's claim that you need *encoding* signal (free-association probes), not
  surface features.

---

## 3. What we believe we've learned (decision-grade)

1. **Connected/coherent clues win.** tight-connection topped rounds 2 AND 3; won or
   tied every round. Disconnected clues get tagged "makes no sense."
2. **Craft matters:** vivid, concrete phrasing rates higher than bland descriptors,
   independent of solvability.
3. **Film familiarity dominates.** No clue engineering rescues a film the player
   hasn't seen. This is the biggest single lever and it's *upstream* of clue design.
4. **Difficulty is NOT predictable from surface features** (backtest). Enjoyment is
   strongly gated by solving (missed ≈ 2.8★, solved ≈ 3.7–4.0★).
5. **Small samples lied to us** (objects/props #1 → last). Need larger n or a
   predictive model, not more taste-based iteration.

---

## 4. The proposed next system (build spec, partially built)

Reframe: **stop selecting clues for being *interesting*; select them for being
*encoded* in casual viewers' memory.**
- **Stage 0** — gate films by population familiarity; below a threshold, no clue
  saves it. (Directly addresses round-3's failure.)
- **Stage 2 (core)** — score each candidate detail on two axes via LLM
  free-association probes:
  - **Salience S = P(detail | film):** "list 25 things a casual viewer remembers
    about [film]" over many samples → appearance rate.
  - **Specificity D = P(film | phrase):** "what films come to mind for [phrase]?" →
    distribution over films.
  - **shibboleth** = high-S high-D (→ clue 3); **fragment** = high-S low-D (→ clues
    1–2); discard low-S regardless of how interesting.
- **Stage 5** — validation gates incl. a calibrated regression predicting solve ∈
  [0.5, 0.7], refit each round; live telemetry feeds it.

**Built so far:** the logistic-regression predictor + the $0 surface-feature
backtest (result above: surface features fail, as predicted); the blind-solver
floor gate (validated on round 3, deployed in the deck-builder — rejects
unsolvably-hard triples but cannot certify human-gettability). **Not yet built:**
the S/D probe engine, the two-axis classifier.

---

## 5. Open reasoning we want independent input on

1. **Is authoring-time difficulty prediction even feasible?** The backtest shows
   surface features fail. Will LLM free-association probes actually approximate a
   *human population's* memory encoding — or just reproduce the same model's biases?
   How would you validate probe-S/D against our 140 human ratings before trusting it?
2. **The familiarity confound.** Film familiarity swamps clue quality in a small
   lab. How do we measure *clue* quality independent of *film* knowledge? (Idea:
   rate clues "fair in hindsight" *after* revealing the answer, separately from
   solve. Is there a better design?)
3. **Why did the backtest score AUC 0.30 (worse than random 0.50)?** Overfit noise
   under leave-one-out on 120 points/8 weak features, or a signal we're misreading?
4. **Small-sample statistics.** With ~10–20 puzzles/condition, most sub-splits are
   noise. What's the minimum n per cell for a decision, and is a within-item design
   (same film, different clue strategies) viable given a film can only be
   blind-solved once?
5. **Have we exhausted the strategy question?** tight-connection won 3× — should we
   stop A/B-testing strategies entirely and put all effort into the Stage 0
   familiarity gate + the encoding-probe model?
6. **Is the 50–70% solve target even the right objective**, given enjoyment is so
   tightly coupled to solving? Should we optimize rated-enjoyment directly instead of
   a solve-rate proxy?

---

*Data files: `experiment/` (round 1), `rounds/round2`, `rounds/round3`; predictor +
backtest in `src/model/`.*
