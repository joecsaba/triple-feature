#!/usr/bin/env -S npx tsx
// Aggregates ratings by HIDDEN strategy and prints a leaderboard. This is the
// payoff: which clue-assembly rules actually played well.
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { STRATEGIES } from "./strategies.js";
import { ALL_TAGS } from "./types.js";
import type { ExperimentPuzzle, Rating, Tag } from "./types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
// Data dir overridable so we can analyze a specific round (round 2 lives in
// rounds/round2/). Mirrors the server's CLUELAB_ROOT.
const DATA = process.env.CLUELAB_ROOT ? resolve(process.env.CLUELAB_ROOT) : ROOT;
const PUZZLES = join(DATA, "puzzles.json");
const RATINGS = join(DATA, "ratings.json");
const TAGS: Tag[] = ALL_TAGS;
const emptyTags = (): Record<Tag, number> =>
  Object.fromEntries(TAGS.map((t) => [t, 0])) as Record<Tag, number>;

async function main() {
  if (!existsSync(PUZZLES)) {
    console.error("No puzzles.json — generate first.");
    process.exit(1);
  }
  const puzzles: ExperimentPuzzle[] = JSON.parse(await readFile(PUZZLES, "utf8"));
  const ratings: Rating[] = existsSync(RATINGS)
    ? JSON.parse(await readFile(RATINGS, "utf8"))
    : [];
  if (!ratings.length) {
    console.error("No ratings yet — play some puzzles first (..\\play.ps1).");
    process.exit(1);
  }

  const stratOf = new Map(puzzles.map((p) => [p.id, p.strategyId]));
  const byId = new Map(puzzles.map((p) => [p.id, p]));

  interface Agg {
    n: number;
    stars: number[];
    solved2: number;
    solved3: number;
    missed: number;
    tags: Record<Tag, number>;
  }
  const fresh = (): Agg => ({
    n: 0, stars: [], solved2: 0, solved3: 0, missed: 0,
    tags: emptyTags(),
  });
  const byStrat = new Map<string, Agg>();
  for (const s of STRATEGIES) byStrat.set(s.id, fresh());

  for (const r of ratings) {
    const sid = stratOf.get(r.puzzleId);
    if (!sid) continue;
    const a = byStrat.get(sid)!;
    a.n++;
    a.stars.push(r.stars);
    if (r.outcome === "solved_2") a.solved2++;
    else if (r.outcome === "solved_3") a.solved3++;
    else a.missed++;
    for (const t of r.tags) if (TAGS.includes(t)) a.tags[t]++;
  }

  const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const rows = STRATEGIES.map((s) => {
    const a = byStrat.get(s.id)!;
    const solveRate = a.n ? (a.solved2 + a.solved3) / a.n : 0;
    return { s, a, mean: avg(a.stars), solveRate };
  })
    .filter((r) => r.a.n > 0)
    .sort((x, y) => y.mean - x.mean);

  const totalRated = ratings.length;
  console.log(`\n  CLUE STRATEGY LEADERBOARD   (${totalRated}/${puzzles.length} puzzles rated)\n`);
  console.log(
    "  rank  ★avg   n   solve%  on2/on3/miss  top tags                strategy",
  );
  console.log("  " + "-".repeat(96));
  rows.forEach((r, i) => {
    const topTags = (Object.entries(r.a.tags) as [Tag, number][])
      .filter(([, n]) => n)
      .sort((p, q) => q[1] - p[1])
      .map(([t, n]) => `${t}:${n}`)
      .join(" ") || "—";
    const split = `${r.a.solved2}/${r.a.solved3}/${r.a.missed}`;
    console.log(
      `  ${String(i + 1).padStart(3)}   ${r.mean.toFixed(2)}  ${String(r.a.n).padStart(2)}   ${(r.solveRate * 100).toFixed(0).padStart(4)}%   ${split.padEnd(12)}  ${topTags.padEnd(22)}  ${r.s.name}`,
    );
  });

  // Strategies with zero ratings yet.
  const unrated = STRATEGIES.filter((s) => (byStrat.get(s.id)!.n === 0)).map((s) => s.id);
  if (unrated.length) console.log(`\n  Not yet rated: ${unrated.join(", ")}`);

  // --- Familiarity-adjusted leaderboard: drop ratings tagged "didnt_know" so the
  // score reflects CLUE quality, not whether the player knew the film. This is the
  // key view — a low rating only counts against the clue when you DID know the movie.
  const known = ratings.filter((r) => !r.tags.includes("didnt_know"));
  const knownByStrat = new Map<string, number[]>();
  for (const s of STRATEGIES) knownByStrat.set(s.id, []);
  for (const r of known) {
    const sid = stratOf.get(r.puzzleId);
    if (sid) knownByStrat.get(sid)!.push(r.stars);
  }
  const adj = STRATEGIES.map((s) => ({ s, stars: knownByStrat.get(s.id)! }))
    .filter((r) => r.stars.length > 0)
    .map((r) => ({ ...r, mean: avg(r.stars) }))
    .sort((x, y) => y.mean - x.mean);
  const skipped = ratings.length - known.length;
  console.log(`\n  FAMILIARITY-ADJUSTED  (excludes ${skipped} "didn't know it" ratings)\n`);
  adj.forEach((r, i) => {
    console.log(`  ${String(i + 1).padStart(2)}   ${r.mean.toFixed(2)}  n=${String(r.stars.length).padStart(2)}  ${r.s.name}`);
  });

  // --- Global tag frequency: the aggregate "why". ---
  const tagTotals = emptyTags();
  for (const r of ratings) for (const t of r.tags) if (t in tagTotals) tagTotals[t]++;
  console.log("\n  WHY (tag totals across all ratings):");
  (Object.entries(tagTotals) as [Tag, number][])
    .filter(([, n]) => n)
    .sort((a, b) => b[1] - a[1])
    .forEach(([t, n]) => console.log(`    ${t.padEnd(16)} ${n}`));

  // --- Stars by solve outcome: shows how much solving drives the score. ---
  const byOut: Record<string, number[]> = { solved_2: [], solved_3: [], missed: [] };
  for (const r of ratings) byOut[r.outcome]?.push(r.stars);
  console.log("\n  STARS BY OUTCOME:");
  for (const o of ["solved_2", "solved_3", "missed"]) {
    const xs = byOut[o];
    console.log(`    ${o.padEnd(9)} ${avg(xs).toFixed(2)}★  (n=${xs.length})`);
  }

  // --- Genre breakdown (when puzzles carry genre labels) ---
  const ratingP = ratings.map((r) => ({ r, p: byId.get(r.puzzleId) })).filter((x) => x.p);
  const withGenre = ratingP.filter((x) => x.p!.genre);
  if (withGenre.length) {
    const byGenre = new Map<string, number[]>();
    const solvedByGenre = new Map<string, number>();
    for (const { r, p } of withGenre) {
      const g = p!.genre!;
      if (!byGenre.has(g)) { byGenre.set(g, []); solvedByGenre.set(g, 0); }
      byGenre.get(g)!.push(r.stars);
      if (r.outcome !== "missed") solvedByGenre.set(g, solvedByGenre.get(g)! + 1);
    }
    console.log("\n  BY GENRE:");
    [...byGenre.entries()].map(([g, xs]) => ({ g, xs, m: avg(xs) })).sort((a, b) => b.m - a.m)
      .forEach(({ g, xs, m }) =>
        console.log(`    ${g.padEnd(24)} ${m.toFixed(2)}★  solve ${(100 * solvedByGenre.get(g)! / xs.length).toFixed(0).padStart(3)}%  (n=${xs.length})`));
  }

  // --- Genre-hint A/B: did showing "Name this <genre>" lift solving / ratings? ---
  const hintOn = ratingP.filter((x) => x.p!.showGenre);
  const hintOff = ratingP.filter((x) => x.p!.genre && !x.p!.showGenre);
  if (hintOn.length && hintOff.length) {
    const solve = (xs: typeof hintOn) => (100 * xs.filter((x) => x.r.outcome !== "missed").length) / xs.length;
    const stars = (xs: typeof hintOn) => avg(xs.map((x) => x.r.stars));
    console.log("\n  GENRE-HINT A/B:");
    console.log(`    hint SHOWN   ${stars(hintOn).toFixed(2)}★  solve ${solve(hintOn).toFixed(0)}%  (n=${hintOn.length})`);
    console.log(`    hint HIDDEN  ${stars(hintOff).toFixed(2)}★  solve ${solve(hintOff).toFixed(0)}%  (n=${hintOff.length})`);
  }

  // Headline hypotheses for the raw top 3.
  console.log("\n  TOP 3 (raw ★) — what they were:");
  rows.slice(0, 3).forEach((r, i) => {
    console.log(`   ${i + 1}. [${r.s.id}] ${r.s.name} — ${r.mean.toFixed(2)}★`);
    console.log(`      hypothesis: ${r.s.hypothesis}`);
  });
  console.log("");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
