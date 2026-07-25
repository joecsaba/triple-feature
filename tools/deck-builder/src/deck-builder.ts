#!/usr/bin/env -S npx tsx
// Triple Feature deck-builder CLI.
// Researches films with the Gemini API (Google Search grounding) and emits a
// validated movies.json. Resumable, concurrency-limited, with a Stage-5 collision
// pass. The detail-quality gates (below) are enforced HERE in code, not left to
// the model's judgment.
import "dotenv/config";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { assembleTriple, DEFAULT_MODEL, makeClient, researchFilm } from "./gemini.js";
import { canonicalTag, findCollisions } from "./collision.js";
import { filterDetails } from "./filters.js";
import { titleCaseClue } from "./format.js";
import { probeBreadth, solveBlind, type SolveResult } from "./solver.js";
import type { AssemblyResult, FilmInput, Puzzle, ResearchResult } from "./types.js";

// Assembly gates, applied in order per attempt: (1) hard 1-2 word cap; (2) breadth
// — each clue ALONE must fit many films (no one-film signature phrases); (3) blind-
// solver difficulty floor (round-3 validated: a strong model's "missed" flagged only
// puzzles the human also missed). A failed gate re-assembles with concrete feedback
// up to ASSEMBLY_RETRIES times; a puzzle that still fails is flagged for review.
const SOLVER_GATE = (process.env.DECK_SOLVER ?? "on").toLowerCase() !== "off";
const BREADTH_GATE = (process.env.DECK_BREADTH ?? "on").toLowerCase() !== "off";
const ASSEMBLY_RETRIES = Number(process.env.ASSEMBLY_RETRIES ?? 2);

// Research is the expensive step (grounded search) and is stable per film, so it's
// cached on disk — rule changes to assembly/gates re-run cheaply against the cache.
// --force-research re-harvests.
const CACHE_DIR = resolve("research-cache");
const slugify = (t: string) =>
  t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

async function researchCached(
  client: ReturnType<typeof makeClient>,
  model: string,
  title: string,
  force: boolean,
): Promise<ResearchResult> {
  const path = join(CACHE_DIR, `${slugify(title)}.json`);
  if (!force && existsSync(path)) {
    return JSON.parse(await readFile(path, "utf8")) as ResearchResult;
  }
  const research = await researchFilm(client, model, title);
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(path, JSON.stringify(research, null, 2) + "\n", "utf8");
  return research;
}

interface Args {
  input: string;
  output: string;
  model: string;
  concurrency: number;
  limit: number | null;
  force: boolean;
  forceResearch: boolean;
}

function parseArgs(argv: string[]): Args {
  const get = (flag: string, def?: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
  };
  return {
    input: resolve(get("--input", "films.json")!),
    output: resolve(get("--output", "out/movies.json")!),
    model: get("--model", DEFAULT_MODEL)!,
    concurrency: Number(get("--concurrency", "3")),
    limit: argv.includes("--limit") ? Number(get("--limit")) : null,
    force: argv.includes("--force"),
    forceResearch: argv.includes("--force-research"),
  };
}

/** Load the film list. Accepts ["Toy Story", ...] or [{title, id?, accepts?}, ...]. */
async function loadFilms(path: string): Promise<FilmInput[]> {
  const raw = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(raw)) throw new Error(`${path} must be a JSON array.`);
  return raw.map((f: unknown, i: number): FilmInput =>
    typeof f === "string" ? { title: f, id: i + 1 } : (f as FilmInput),
  );
}

async function loadExisting(path: string): Promise<Map<string, Puzzle>> {
  if (!existsSync(path)) return new Map();
  const raw = JSON.parse(await readFile(path, "utf8")) as Puzzle[];
  return new Map(raw.map((p) => [p.title, p]));
}

async function saveDeck(path: string, byTitle: Map<string, Puzzle>): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const deck = [...byTitle.values()].sort((a, b) => a.id - b.id);
  await writeFile(path, JSON.stringify(deck, null, 2) + "\n", "utf8");
}

/** Run async tasks with a fixed concurrency cap. */
async function pool<T>(items: T[], limit: number, fn: (item: T, i: number) => Promise<void>) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      await fn(items[i], i);
    }
  });
  await Promise.all(workers);
}

async function buildOne(
  client: ReturnType<typeof makeClient>,
  model: string,
  film: FilmInput,
  id: number,
  forceResearch: boolean,
): Promise<Puzzle> {
  const research = await researchCached(client, model, film.title, forceResearch);
  const { usable, dropped } = filterDetails(research.details);
  if (usable.length < 3) {
    const tally = Object.entries(dropped)
      .filter(([, n]) => n)
      .map(([r, n]) => `${r}:${n}`)
      .join(" ");
    throw new Error(
      `${film.title}: only ${usable.length}/${research.details.length} details cleared the gates (dropped ${tally}). Loosen MIN_* or rerun.`,
    );
  }
  let asm: AssemblyResult | null = null;
  let solve: SolveResult | null = null;
  let lastFail = "";
  let narrowClues: string[] = [];
  let feedback = "";
  for (let attempt = 0; attempt <= ASSEMBLY_RETRIES; attempt++) {
    asm = await assembleTriple(client, model, film.title, usable, [], feedback);
    if (asm.clues.length !== 3) {
      throw new Error(`${film.title}: assembler returned ${asm.clues.length} clues.`);
    }
    solve = null;
    narrowClues = [];

    // Gate 1: hard 1-2 word cap.
    const tooLong = asm.clues.filter((c) => c.trim().split(/\s+/).length > 2);
    if (tooLong.length) {
      lastFail = `word cap: ${tooLong.join(" / ")}`;
      feedback = `REJECTED: these clues break the HARD 2-word limit: ${tooLong
        .map((c) => `"${c}"`)
        .join(", ")}. Every clue must be 1-2 words — prefer a single generic noun.`;
      continue;
    }

    // Gate 2: breadth — each clue ALONE must plausibly fit many films.
    if (BREADTH_GATE) {
      const probes = await Promise.all(
        asm.clues.map((c) => probeBreadth(client, model, c)),
      );
      const narrow = probes.filter((p) => !p.broad);
      if (narrow.length) {
        narrowClues = narrow.map((p) => p.clue);
        lastFail = `breadth: ${narrowClues.join(" / ")}`;
        feedback = `REJECTED: these clues are too specific ALONE: ${narrow
          .map(
            (p) =>
              `"${p.clue}" (${
                p.isSignature
                  ? "a one-film signature phrase"
                  : `only fits ~${p.films.length} films`
              })`,
          )
          .join("; ")}. Each clue by itself must plausibly fit 20+ films; only the three TOGETHER may be unique. Reword the same detail as a broader GENERIC noun (e.g. "Royale With Cheese" -> "Cheeseburger") or pick a different detail.`;
        continue;
      }
    }

    // Gate 3: difficulty floor — if a strong blind solver can't name the film even
    // with all three clues, no human will.
    if (!SOLVER_GATE) {
      lastFail = "";
      break;
    }
    const accepts = Array.from(new Set([...(film.accepts ?? []), ...asm.accepts]));
    solve = await solveBlind(client, model, asm.clues as [string, string, string], film.title, accepts, "expert");
    if (solve.outcome !== "missed") {
      lastFail = "";
      break;
    }
    lastFail = "solver: missed with all 3 clues";
    const guesses = solve.stages.map((s) => `"${s.guess}"`).join(", then ");
    feedback = `A blind test-solver with strong film knowledge could NOT identify the film from your previous triple [${asm.clues.join(
      ", ",
    )}] — even with all three clues it guessed ${guesses}. That set is too hard for real players. Keep a coherent clue-1/clue-2 pair, but make clue 3 a decisively stronger closer: the most famous, most accessible detail in the pool that is not the single poster-moment giveaway.`;
  }
  if (!asm) throw new Error(`${film.title}: assembly produced nothing.`);
  if (lastFail) {
    console.warn(`  ⚠ ${film.title}: still failing after ${ASSEMBLY_RETRIES} retry(ies) — ${lastFail} — flagged for review.`);
  }
  if (!asm.connection?.trim()) {
    console.warn(`  ⚠ ${film.title}: no clue 1↔2 connection stated — review this one.`);
  }

  // Merge clue tags + the full research tag pool into detail_tags (the collision index).
  const detailTags = Array.from(
    new Set([
      ...asm.tags.map(canonicalTag),
      ...research.details.map((d) => canonicalTag(d.tag)),
    ]),
  ).filter(Boolean);

  return {
    id,
    title: film.title,
    clues: asm.clues.slice(0, 3).map(titleCaseClue) as [string, string, string],
    accepts: Array.from(new Set([...(film.accepts ?? []), ...asm.accepts])),
    difficulty: asm.difficulty,
    genre: film.genre ?? research.genre,
    oscar_winner: film.oscar_winner ?? research.oscar_winner ?? false,
    researched: true,
    detail_tags: detailTags,
    detail_sources: research.sources,
    connection: asm.connection,
    solve_rate: null,
    ...(solve
      ? {
          solver_outcome: solve.outcome,
          solver_guesses: solve.stages.map((s) => s.guess),
        }
      : {}),
    ...(narrowClues.length ? { breadth_flag: narrowClues } : {}),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_API_KEY) {
    console.error("Missing GEMINI_API_KEY (set it in .env or the environment).");
    process.exit(1);
  }

  const films = (await loadFilms(args.input)).slice(0, args.limit ?? undefined);
  const byTitle = await loadExisting(args.output);
  const client = makeClient();

  const todo = films.filter((f) => args.force || !byTitle.get(f.title)?.researched);
  console.log(
    `Films: ${films.length} | already done: ${films.length - todo.length} | to build: ${todo.length} | model: ${args.model} | concurrency: ${args.concurrency}`,
  );

  let done = 0;
  let failed = 0;
  await pool(todo, args.concurrency, async (film) => {
    const id = film.id ?? films.indexOf(film) + 1;
    try {
      const puzzle = await buildOne(client, args.model, film, id, args.forceResearch);
      byTitle.set(film.title, puzzle);
      await saveDeck(args.output, byTitle); // incremental save = resumable
      const link = puzzle.connection ? `  (1↔2: ${puzzle.connection})` : "";
      const gate = puzzle.solver_outcome ? `  [solver: ${puzzle.solver_outcome}]` : "";
      const genre = puzzle.genre ? `  [${puzzle.genre}${puzzle.oscar_winner ? ", Oscar winner" : ""}]` : "";
      console.log(`  ✓ [${++done}/${todo.length}] ${film.title} — ${puzzle.clues.join(" · ")}${genre}${link}${gate}`);
    } catch (e) {
      failed++;
      console.error(`  ✗ ${film.title}: ${(e as Error).message}`);
    }
  });

  // Stage 5: collision pass across the whole deck.
  const deck = [...byTitle.values()];
  const collisions = findCollisions(deck);
  console.log(`\nBuilt ${done} (failed ${failed}). Collision check on ${deck.length} puzzles:`);
  if (collisions.length === 0) {
    console.log("  ✓ no collisions — every triple resolves to exactly one film.");
  } else {
    console.log(`  ⚠ ${collisions.length} collision(s) — re-run --force on these or swap weakest clue:`);
    for (const c of collisions) {
      console.log(`    ${c.title}  [${c.tags.join(", ")}]  collides with: ${c.collidesWith.join(", ")}`);
    }
  }
  console.log(`\nWrote ${args.output}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
