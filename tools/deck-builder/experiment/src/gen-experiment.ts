#!/usr/bin/env -S npx tsx
// Generates the blind experiment deck: each movie gets ONE secret strategy, played
// blind once. Research is cached per movie so re-running to tweak strategies only
// re-runs the cheap assembly call.
import "dotenv/config";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeClient, DEFAULT_MODEL, researchFilm } from "../../src/gemini.js";
import { titleCaseClue } from "../../src/format.js";
import type { ResearchResult } from "../../src/types.js";
import { STRATEGIES } from "./strategies.js";
import { assembleWithStrategy } from "./assemble.js";
import type { ExperimentPuzzle } from "./types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, ".."); // tools/deck-builder/experiment
const CACHE_DIR = join(ROOT, "research-cache");

interface FilmInput { title: string; id?: number; accepts?: string[]; genre?: string; }

function parseArgs(argv: string[]) {
  const get = (f: string, d?: string) => {
    const i = argv.indexOf(f);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
  };
  return {
    input: resolve(get("--input", join(ROOT, "..", "films.json"))!),
    output: resolve(get("--output", join(ROOT, "puzzles.json"))!),
    model: get("--model", DEFAULT_MODEL)!,
    per: Number(get("--per", "4")), // movies per strategy
    concurrency: Number(get("--concurrency", "3")),
    force: argv.includes("--force"), // ignore research cache
    // Comma-separated strategy ids to include (e.g. "S05,S03,S01,S07"); default = all.
    strategies: get("--strategies", "")!.split(",").map((s) => s.trim()).filter(Boolean),
    // A/B the genre hint: half the puzzles show "Name this <genre>", half don't.
    // Only meaningful when the film list carries `genre` labels.
    abGenreHint: argv.includes("--ab-genre-hint"),
  };
}

// Seeded PRNG so movie selection / play order is reproducible (no Math.random).
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(arr: T[], rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function getResearch(
  client: ReturnType<typeof makeClient>,
  model: string,
  title: string,
  force: boolean,
): Promise<ResearchResult> {
  const cachePath = join(CACHE_DIR, slug(title) + ".json");
  if (!force && existsSync(cachePath)) {
    return JSON.parse(await readFile(cachePath, "utf8")) as ResearchResult;
  }
  const res = await researchFilm(client, model, title);
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(cachePath, JSON.stringify(res, null, 2));
  return res;
}

async function pool<T>(items: T[], limit: number, fn: (x: T, i: number) => Promise<void>) {
  let cur = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (cur < items.length) {
        const i = cur++;
        await fn(items[i], i);
      }
    }),
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_API_KEY) {
    console.error("Missing GEMINI_API_KEY (run ..\\set-key.ps1 first).");
    process.exit(1);
  }

  const films = JSON.parse(await readFile(args.input, "utf8")) as (string | FilmInput)[];
  const list: FilmInput[] = films.map((f) => (typeof f === "string" ? { title: f } : f));

  // Optional strategy subset (round 2 uses the round-1 winners only).
  const strategySet = args.strategies.length
    ? STRATEGIES.filter((s) => args.strategies.includes(s.id))
    : STRATEGIES;
  if (args.strategies.length && strategySet.length !== args.strategies.length) {
    const found = new Set(strategySet.map((s) => s.id));
    console.error(`Unknown strategy id(s): ${args.strategies.filter((id) => !found.has(id)).join(", ")}`);
    process.exit(1);
  }

  const need = strategySet.length * args.per;
  if (list.length < need) {
    console.error(`Need ${need} movies (${strategySet.length} strategies x ${args.per}); list has ${list.length}.`);
    process.exit(1);
  }

  // Deterministic: shuffle movies, take `need`, assign strategy round-robin so each
  // strategy gets exactly `per` distinct movies and no movie repeats.
  const rnd = mulberry32(1337);
  const chosen = shuffled(list, rnd).slice(0, need);
  // Track per-strategy index so the genre-hint A/B splits evenly WITHIN each
  // strategy (even idx = hint shown, odd = hidden) — a clean 2x2 (strategy x hint).
  const perStratCount: Record<string, number> = {};
  const assignments = chosen.map((film, i) => {
    const strategy = strategySet[i % strategySet.length];
    const k = (perStratCount[strategy.id] = (perStratCount[strategy.id] ?? 0) + 1) - 1;
    const showGenre = args.abGenreHint && !!film.genre && k % 2 === 0;
    return { film, strategy, showGenre };
  });

  console.log(
    `Generating ${need} puzzles | ${strategySet.length} strategies (${strategySet.map((s) => s.id).join(",")}) x ${args.per} | model ${args.model} | concurrency ${args.concurrency}`,
  );

  const client = makeClient();
  const puzzles: ExperimentPuzzle[] = [];
  let done = 0;
  let failed = 0;

  await pool(assignments, args.concurrency, async ({ film, strategy, showGenre }, i) => {
    try {
      const research = await getResearch(client, args.model, film.title, args.force);
      // Experiment safety floor: drop spoilers only. Everything else (giveaways,
      // jargon, etc.) stays — letting each strategy pull what it wants is the point.
      const safePool = research.details.filter((d) => !d.is_spoiler);
      if (safePool.length < 3) throw new Error(`only ${safePool.length} non-spoiler details`);

      const asm = await assembleWithStrategy(client, args.model, film.title, safePool, strategy);
      if (asm.clues.length !== 3) throw new Error(`got ${asm.clues.length} clues`);

      puzzles.push({
        id: `p${String(i + 1).padStart(3, "0")}`,
        title: film.title,
        accepts: Array.from(new Set([...(film.accepts ?? []), ...(asm.accepts ?? [])])),
        clues: asm.clues.slice(0, 3).map(titleCaseClue) as [string, string, string],
        strategyId: strategy.id,
        notes: asm.notes ?? "",
        genre: film.genre,
        showGenre,
      });
      done++;
      const hint = showGenre ? ` {hint:${film.genre}}` : "";
      console.log(`  ✓ [${done}/${need}] ${film.title}  [${strategy.id}]${hint}  ${asm.clues.join(" · ")}`);
    } catch (e) {
      failed++;
      console.error(`  ✗ ${film.title} [${strategy.id}]: ${(e as Error).message}`);
    }
  });

  // Shuffle play order so it doesn't correlate with strategy (blindness).
  const ordered = shuffled(puzzles, mulberry32(7));
  await mkdir(dirname(args.output), { recursive: true });
  await writeFile(args.output, JSON.stringify(ordered, null, 2) + "\n");

  console.log(`\nWrote ${ordered.length} puzzles to ${args.output} (failed ${failed}).`);
  console.log(`Research cached in ${CACHE_DIR} — re-runs only redo assembly unless --force.`);
  console.log(`Next: ..\\play.ps1  (then rate them blind), then npm run analyze.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
