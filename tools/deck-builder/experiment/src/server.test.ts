#!/usr/bin/env -S npx tsx
// End-to-end server test: spawns the server against a synthetic puzzles.json in a
// temp dir, hits every endpoint via fetch, asserts blindness + rating persistence.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, cpSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, ".."); // experiment/
const PORT = 5199;
const BASE = `http://localhost:${PORT}`;

let pass = 0, fail = 0;
const ok = (label: string, cond: boolean) => { cond ? pass++ : (fail++, console.error(`  ✗ ${label}`)); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  // Sandbox: temp dir with our own puzzles.json so we never touch real ratings.
  const dir = mkdtempSync(join(tmpdir(), "cluelab-"));
  mkdirSync(join(dir, "public"), { recursive: true });
  cpSync(join(ROOT, "public", "index.html"), join(dir, "public", "index.html"));
  const puzzles = [
    { id: "p001", title: "Jaws", accepts: [], clues: ["Mayor", "Yellow Barrels", "Bigger Boat"], strategyId: "S01", notes: "t" },
    { id: "p002", title: "The Matrix", accepts: ["matrix"], clues: ["Red Pill", "Green Tint", "No Spoon"], strategyId: "S05", notes: "t" },
  ];
  writeFileSync(join(dir, "puzzles.json"), JSON.stringify(puzzles));

  // server.ts resolves paths relative to its own file, so copy it + deps in? No —
  // simpler: server uses ROOT = dirname(server.ts)/.. . We instead point it at the
  // sandbox via cwd-independent absolute paths by symlinking isn't portable. Easiest:
  // run the real server (real public/index.html) but override puzzles/ratings via env.
  // server.ts doesn't read those envs, so we run it from a copied src instead:
  const srv = spawn(
    process.execPath,
    [join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), join(ROOT, "src", "server.ts")],
    { env: { ...process.env, PORT: String(PORT), CLUELAB_ROOT: dir }, stdio: "pipe" },
  );
  srv.stderr.on("data", (d) => process.stderr.write(`[srv] ${d}`));

  try {
    // wait for listen
    let up = false;
    for (let i = 0; i < 40; i++) {
      try { await fetch(`${BASE}/api/state`); up = true; break; } catch { await sleep(150); }
    }
    ok("server came up", up);

    const state = await (await fetch(`${BASE}/api/state`)).json();
    ok("state lists 2 puzzles", state.puzzles.length === 2);
    ok("state has total", state.total === 2);
    const raw = JSON.stringify(state);
    ok("state hides title", !/Jaws|Matrix/.test(raw));
    ok("state hides strategy", !/strategyId|S01|S05/.test(raw));
    ok("state exposes clues", /Yellow Barrels/.test(raw));

    const wrong = await (await fetch(`${BASE}/api/guess`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ puzzleId: "p001", guess: "Star Wars" }) })).json();
    ok("wrong guess -> false", wrong.correct === false);
    const right = await (await fetch(`${BASE}/api/guess`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ puzzleId: "p001", guess: "jaws" }) })).json();
    ok("right guess (lowercase) -> true", right.correct === true);
    const fuzzy = await (await fetch(`${BASE}/api/guess`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ puzzleId: "p002", guess: "the matrix" }) })).json();
    ok("alias/article guess -> true", fuzzy.correct === true);

    const reveal = await (await fetch(`${BASE}/api/reveal`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ puzzleId: "p001" }) })).json();
    ok("reveal returns title", reveal.title === "Jaws");

    const post = (b: unknown) => fetch(`${BASE}/api/rate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });

    const rate = await (await post({ puzzleId: "p001", stars: 4, tags: ["vivid", "bogus"], outcome: "solved_3" })).json();
    ok("high-score rate ok (no reason needed)", rate.ok === true && rate.ratedCount === 1);

    // Low score with NO reason tag -> 400 (the why-channel guard).
    const lowNoReason = await post({ puzzleId: "p001", stars: 2, tags: [], outcome: "missed" });
    ok("low score, no reason -> 400", lowNoReason.status === 400);
    // Low score with only a POSITIVE tag -> still 400 (positives aren't reasons).
    const lowPosOnly = await post({ puzzleId: "p001", stars: 1, tags: ["clever"], outcome: "missed" });
    ok("low score, positive-only -> 400", lowPosOnly.status === 400);
    // Low score with "didnt_know" -> accepted (context counts as a reason).
    const lowDidntKnow = await (await post({ puzzleId: "p001", stars: 2, tags: ["didnt_know"], outcome: "missed" })).json();
    ok("low score + didnt_know -> ok", lowDidntKnow.ok === true);
    // Low score with a defect tag -> accepted.
    const lowDefect = await (await post({ puzzleId: "p001", stars: 1, tags: ["generic", "bogus"], outcome: "solved_3" })).json();
    ok("low score + defect -> ok, dedupes", lowDefect.ok === true && lowDefect.ratedCount === 1);

    const badStars = await post({ puzzleId: "p002", stars: 9, tags: ["generic"] });
    ok("stars out of range -> 400", badStars.status === 400);

    // ratings.json written in sandbox, bogus tag filtered, latest write kept
    const rpath = join(dir, "ratings.json");
    ok("ratings.json persisted", existsSync(rpath));
    if (existsSync(rpath)) {
      const saved = JSON.parse(readFileSync(rpath, "utf8"));
      ok("one rating saved (deduped)", saved.length === 1);
      ok("dedupe kept latest", saved[0].stars === 1 && saved[0].tags.includes("generic"));
      ok("bogus tag filtered", !saved[0].tags.includes("bogus"));
      ok("server stamped ts", typeof saved[0].ts === "number");
    }

    // after rating p001, state.ratedIds should include it
    const state2 = await (await fetch(`${BASE}/api/state`)).json();
    ok("ratedIds reflects rating", state2.ratedIds.includes("p001"));

    const idx = await fetch(`${BASE}/`);
    ok("serves index html", idx.status === 200 && (await idx.text()).includes("Blind Clue Lab"));
  } finally {
    srv.kill();
    await sleep(300); // let the child fully close before we exit (avoids libuv teardown race on Windows)
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
}
main();
