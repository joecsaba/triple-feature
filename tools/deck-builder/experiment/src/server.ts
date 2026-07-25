#!/usr/bin/env -S npx tsx
// Blind play+rate server. Holds the full puzzle records in memory but only ever
// sends the browser the clues (never the title until the round ends, never the
// strategy at all). Ratings persist to ratings.json server-side (no browser
// storage — per project rule).
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isMatch } from "./matcher.js";
import { ALL_TAGS, REASON_TAGS } from "./types.js";
import type { ExperimentPuzzle, Rating, Tag } from "./types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
// Data dir is overridable (CLUELAB_ROOT) so tests can sandbox without touching
// the real puzzles.json / ratings.json. index.html always comes from the repo.
const DATA = process.env.CLUELAB_ROOT ? resolve(process.env.CLUELAB_ROOT) : ROOT;
const PUZZLES = join(DATA, "puzzles.json");
const RATINGS = join(DATA, "ratings.json");
const INDEX = join(ROOT, "public", "index.html");
const PORT = Number(process.env.PORT ?? 5178);
const VALID_TAGS: Tag[] = ALL_TAGS;

if (!existsSync(PUZZLES)) {
  console.error(`No puzzles.json yet — run  .\\gen-experiment.ps1  first.`);
  process.exit(1);
}
const puzzles: ExperimentPuzzle[] = JSON.parse(readFileSync(PUZZLES, "utf8"));
const byId = new Map(puzzles.map((p) => [p.id, p]));

async function loadRatings(): Promise<Rating[]> {
  if (!existsSync(RATINGS)) return [];
  try {
    return JSON.parse(await readFile(RATINGS, "utf8")) as Rating[];
  } catch {
    return [];
  }
}

function send(res: import("node:http").ServerResponse, code: number, body: unknown, type = "application/json") {
  const data = type === "application/json" ? JSON.stringify(body) : (body as string);
  res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
  res.end(data);
}

function readBody(req: import("node:http").IncomingMessage): Promise<any> {
  return new Promise((resolveBody, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 1e6) reject(new Error("body too large"));
    });
    req.on("end", () => {
      try {
        resolveBody(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
  });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
    const path = url.pathname;

    // --- Play UI ---
    if (req.method === "GET" && (path === "/" || path === "/index.html")) {
      return send(res, 200, await readFile(INDEX, "utf8"), "text/html; charset=utf-8");
    }

    // --- Blind state: clues only + which ids are already rated ---
    if (req.method === "GET" && path === "/api/state") {
      const ratings = await loadRatings();
      const ratedIds = ratings.map((r) => r.puzzleId);
      // genre is sent ONLY when this puzzle's variant opts in (showGenre) — the
      // hint is a controlled A/B variable, not leaked otherwise.
      const blind = puzzles.map((p) => ({
        id: p.id,
        clues: p.clues,
        ...(p.showGenre && p.genre ? { genre: p.genre } : {}),
      }));
      return send(res, 200, { puzzles: blind, ratedIds, total: puzzles.length });
    }

    // --- Check a guess (matcher runs server-side; title not leaked here) ---
    if (req.method === "POST" && path === "/api/guess") {
      const { puzzleId, guess } = await readBody(req);
      const p = byId.get(puzzleId);
      if (!p) return send(res, 404, { error: "unknown puzzle" });
      return send(res, 200, { correct: isMatch(String(guess ?? ""), p.title, p.accepts) });
    }

    // --- Reveal the answer (called only when the round ends) ---
    if (req.method === "POST" && path === "/api/reveal") {
      const { puzzleId } = await readBody(req);
      const p = byId.get(puzzleId);
      if (!p) return send(res, 404, { error: "unknown puzzle" });
      return send(res, 200, { title: p.title });
    }

    // --- Record a rating (dedupe by puzzleId; server stamps time) ---
    if (req.method === "POST" && path === "/api/rate") {
      const { puzzleId, stars, tags, outcome } = await readBody(req);
      const p = byId.get(puzzleId);
      if (!p) return send(res, 404, { error: "unknown puzzle" });
      const s = Number(stars);
      if (!(s >= 1 && s <= 5)) return send(res, 400, { error: "stars must be 1-5" });
      const cleanTags: Tag[] = Array.isArray(tags) ? tags.filter((t: Tag) => VALID_TAGS.includes(t)) : [];
      // The why-channel matters most on low scores — require a reason there
      // (a clue defect, or "didn't know it"). Positive-only tags don't count.
      if (s <= 2 && !cleanTags.some((t) => REASON_TAGS.includes(t)))
        return send(res, 400, { error: "low scores need at least one reason tag" });
      const rating: Rating = {
        puzzleId,
        stars: s,
        tags: cleanTags,
        outcome: ["solved_2", "solved_3", "missed"].includes(outcome) ? outcome : "missed",
        ts: Date.now(),
      };
      const ratings = (await loadRatings()).filter((r) => r.puzzleId !== puzzleId);
      ratings.push(rating);
      await writeFile(RATINGS, JSON.stringify(ratings, null, 2) + "\n");
      return send(res, 200, { ok: true, ratedCount: ratings.length, total: puzzles.length });
    }

    return send(res, 404, { error: "not found" });
  } catch (e) {
    return send(res, 500, { error: (e as Error).message });
  }
});

server.listen(PORT, () => {
  console.log(`\n  Triple Feature — blind clue lab`);
  console.log(`  ${puzzles.length} puzzles loaded. Open:  http://localhost:${PORT}`);
  console.log(`  Ratings save to ${RATINGS}. Ctrl+C to stop.\n`);
});
