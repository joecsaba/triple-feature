#!/usr/bin/env -S npx tsx
// Blind-solver validation: run the LLM solver over an already-rated round and
// cross-tabulate its outcomes against the human's. This answers "does the solver
// predict human difficulty?" BEFORE we trust it as a gate in the deck-builder.
//
//   npx tsx src/solve-test.ts --puzzles rounds/round3/puzzles.json --persona casual
//
// Results are cached per (puzzles file, persona) and saved incrementally, so a
// re-run only plays the puzzles it hasn't played yet (--force replays all).
import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { makeClient, DEFAULT_MODEL } from "../../src/gemini.js";
import { solveBlind, type SolveResult, type SolverPersona } from "../../src/solver.js";
import type { ExperimentPuzzle, Outcome, Rating } from "./types.js";

interface Args {
  puzzles: string;
  ratings: string | null;
  persona: SolverPersona;
  model: string;
  concurrency: number;
  output: string;
  force: boolean;
}

function parseArgs(argv: string[]): Args {
  const get = (flag: string, def?: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
  };
  const puzzles = resolve(get("--puzzles", "rounds/round3/puzzles.json")!);
  const persona = (get("--persona", "casual") as SolverPersona);
  if (persona !== "casual" && persona !== "expert") {
    throw new Error(`--persona must be casual or expert, got "${persona}"`);
  }
  const defaultRatings = join(dirname(puzzles), "ratings.json");
  const ratingsArg = get("--ratings", existsSync(defaultRatings) ? defaultRatings : "none")!;
  return {
    puzzles,
    ratings: ratingsArg === "none" ? null : resolve(ratingsArg),
    persona,
    model: get("--model", DEFAULT_MODEL)!,
    concurrency: Number(get("--concurrency", "4")),
    output: resolve(get("--output", join(dirname(puzzles), `solver-${persona}.json`))!),
    force: argv.includes("--force"),
  };
}

interface ResultsFile {
  model: string;
  persona: SolverPersona;
  results: Record<string, SolveResult>; // by puzzle id
}

async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let cursor = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (cursor < items.length) await fn(items[cursor++]);
  });
  await Promise.all(workers);
}

const OUTCOMES: Outcome[] = ["solved_2", "solved_3", "missed"];
const SHORT: Record<Outcome, string> = { solved_2: "on2 ", solved_3: "on3 ", missed: "MISS" };

function tally(outcomes: Outcome[]): string {
  const n = (o: Outcome) => outcomes.filter((x) => x === o).length;
  const solved = n("solved_2") + n("solved_3");
  const pct = outcomes.length ? Math.round((100 * solved) / outcomes.length) : 0;
  return `on2 ${n("solved_2")}  on3 ${n("solved_3")}  missed ${n("missed")}   solve ${pct}%`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const puzzles: ExperimentPuzzle[] = JSON.parse(await readFile(args.puzzles, "utf8"));
  const ratings: Rating[] = args.ratings
    ? JSON.parse(await readFile(args.ratings, "utf8"))
    : [];
  const humanById = new Map(ratings.map((r) => [r.puzzleId, r]));

  let file: ResultsFile = { model: args.model, persona: args.persona, results: {} };
  if (!args.force && existsSync(args.output)) {
    file = JSON.parse(await readFile(args.output, "utf8"));
    if (file.model !== args.model) {
      console.warn(`  ! cached results used model ${file.model}, requested ${args.model} — pass --force to replay`);
    }
  }

  const todo = puzzles.filter((p) => !file.results[p.id]);
  console.log(
    `\n  BLIND SOLVER  persona=${args.persona}  model=${args.model}\n  puzzles: ${puzzles.length}  cached: ${puzzles.length - todo.length}  to play: ${todo.length}\n`,
  );

  if (todo.length > 0) {
    const client = makeClient();
    let done = 0;
    await pool(todo, args.concurrency, async (p) => {
      try {
        const r = await solveBlind(client, args.model, p.clues, p.title, p.accepts, args.persona);
        file.results[p.id] = r;
        await writeFile(args.output, JSON.stringify(file, null, 2) + "\n", "utf8");
        const g = r.stages.map((s) => `"${s.guess}"(${s.confidence})`).join(" -> ");
        console.log(`  ${SHORT[r.outcome]} [${++done}/${todo.length}] ${p.title} — ${g}`);
      } catch (e) {
        console.error(`  ERR  ${p.title}: ${(e as Error).message}`);
      }
    });
  }

  const played = puzzles.filter((p) => file.results[p.id]);
  if (!played.length) {
    console.error("  no solver results — nothing to report.");
    process.exit(1);
  }

  console.log(`\n  SOLVER OUTCOMES (${played.length} puzzles):`);
  console.log(`    solver: ${tally(played.map((p) => file.results[p.id].outcome))}`);

  const rated = played.filter((p) => humanById.has(p.id));
  if (rated.length) {
    console.log(`    human:  ${tally(rated.map((p) => humanById.get(p.id)!.outcome))}`);

    // Confusion matrix, human rows x solver cols.
    console.log(`\n  CONFUSION (rows = human, cols = solver):`);
    console.log(`               on2   on3   miss`);
    for (const h of OUTCOMES) {
      const row = OUTCOMES.map(
        (s) =>
          rated.filter(
            (p) => humanById.get(p.id)!.outcome === h && file.results[p.id].outcome === s,
          ).length,
      );
      console.log(`    ${SHORT[h]}      ${row.map((n) => String(n).padStart(3)).join("   ")}`);
    }

    const solvedBin = (o: Outcome) => o !== "missed";
    const agree = rated.filter(
      (p) => solvedBin(humanById.get(p.id)!.outcome) === solvedBin(file.results[p.id].outcome),
    ).length;
    const humanMissed = rated.filter((p) => humanById.get(p.id)!.outcome === "missed");
    const caughtHard = humanMissed.filter((p) => file.results[p.id].outcome === "missed").length;
    const humanSolved = rated.filter((p) => humanById.get(p.id)!.outcome !== "missed");
    const agreedEasy = humanSolved.filter((p) => file.results[p.id].outcome !== "missed").length;

    console.log(`\n  AS A TOO-HARD DETECTOR:`);
    console.log(`    solved-vs-missed agreement: ${agree}/${rated.length} (${Math.round((100 * agree) / rated.length)}%)`);
    if (humanMissed.length)
      console.log(`    human-missed caught by solver: ${caughtHard}/${humanMissed.length}`);
    if (humanSolved.length)
      console.log(`    human-solved also solver-solved: ${agreedEasy}/${humanSolved.length}`);
  }

  // Confidence separation: does self-reported confidence carry signal?
  const finals = played.map((p) => {
    const st = file.results[p.id].stages;
    return { correct: st[st.length - 1].correct, first: st[0] };
  });
  const avg = (xs: number[]) =>
    xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : 0;
  console.log(`\n  STAGE-1 CONFIDENCE:  when eventually correct ${avg(
    finals.filter((f) => f.correct).map((f) => f.first.confidence),
  )}  vs wrong ${avg(finals.filter((f) => !f.correct).map((f) => f.first.confidence))}`);

  console.log(`\n  PER-PUZZLE (human | solver):`);
  const order: Record<Outcome, number> = { missed: 0, solved_3: 1, solved_2: 2 };
  for (const p of [...rated].sort(
    (a, b) =>
      order[humanById.get(a.id)!.outcome] - order[humanById.get(b.id)!.outcome] ||
      a.title.localeCompare(b.title),
  )) {
    const h = humanById.get(p.id)!;
    const s = file.results[p.id];
    const guesses = s.stages.map((st) => `"${st.guess}"(${st.confidence})`).join(" -> ");
    console.log(
      `    ${h.stars}* ${SHORT[h.outcome]} | ${SHORT[s.outcome]} ${p.title.padEnd(28)} ${p.clues.join(" · ")}  ${guesses}`,
    );
  }
  for (const p of played.filter((p) => !humanById.has(p.id))) {
    const s = file.results[p.id];
    console.log(`    -- unrated | ${SHORT[s.outcome]} ${p.title}`);
  }
  console.log(`\n  results saved: ${args.output}\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
