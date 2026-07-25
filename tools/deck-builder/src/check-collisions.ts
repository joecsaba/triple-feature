#!/usr/bin/env -S npx tsx
// Standalone Stage-5 check over an existing movies.json. No API calls.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { findCollisions } from "./collision.js";
import type { Puzzle } from "./types.js";

const path = resolve(process.argv[2] ?? "out/movies.json");
const deck = JSON.parse(await readFile(path, "utf8")) as Puzzle[];

// Tolerate a hand-authored deck with no detail_tags by falling back to clues.
for (const p of deck) p.detail_tags ??= [...p.clues];

const collisions = findCollisions(deck);
if (collisions.length === 0) {
  console.log(`✓ ${deck.length} puzzles, no collisions.`);
} else {
  console.log(`⚠ ${collisions.length} collision(s) in ${deck.length} puzzles:`);
  for (const c of collisions) {
    console.log(`  ${c.title}  [${c.tags.join(", ")}]  →  ${c.collidesWith.join(", ")}`);
  }
  process.exit(1);
}
