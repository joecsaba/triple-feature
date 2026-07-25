#!/usr/bin/env -S npx tsx
// Assertions for clue casing. Run: npm run test:format
import { titleCaseClue } from "./format.js";

let pass = 0;
let fail = 0;
function eq(input: string, want: string) {
  const got = titleCaseClue(input);
  if (got === want) {
    pass++;
  } else {
    fail++;
    console.error(`  ✗ "${input}" -> "${got}", want "${want}"`);
  }
}

// From the smoke test: normalize ALL CAPS and lowercase to Title Case.
eq("SKETCHBOOK", "Sketchbook");
eq("baby monitor", "Baby Monitor");
eq("YELLOW BARRELS", "Yellow Barrels");
eq("no spoon", "No Spoon");
eq("White Rabbit", "White Rabbit"); // already correct

// Preserve real names / brands / stylized titles.
eq("FedEx", "FedEx");
eq("WALL-E", "WALL-E");
eq("iPhone", "iPhone");

// Short acronyms stay; long all-caps get cased.
eq("BB Gun", "BB Gun");
eq("DNA", "DNA");
eq("FBI Agent", "FBI Agent");

// Hyphenated common words get title-cased per part.
eq("upside-down", "Upside-Down");

// Whitespace tidy.
eq("  grand   staircase  ", "Grand Staircase");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
