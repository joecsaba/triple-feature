#!/usr/bin/env -S npx tsx
// Lightweight assertions for the quality gates. Run: npm run test:filters
import { filterDetails, rejectionReason } from "./filters.js";
import type { RankedDetail } from "./types.js";

const base: RankedDetail = {
  detail: "x",
  tag: "x",
  salience: 5,
  obliqueness: 4,
  accessibility: 5,
  is_film_specific: false,
  is_giveaway: false,
  is_spoiler: false,
  sources: ["fandom.com", "screenrant.com"],
};
const d = (o: Partial<RankedDetail>): RankedDetail => ({ ...base, ...o });

let pass = 0;
let fail = 0;
function eq(label: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) {
    pass++;
  } else {
    fail++;
    console.error(`  ✗ ${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}

// Jaws cases, exactly as discussed.
eq("bigger boat passes", rejectionReason(d({ tag: "bigger boat" })), null);
eq("amity island -> film_specific", rejectionReason(d({ tag: "amity island", is_film_specific: true })), "film_specific");
eq("dolly zoom -> jargon", rejectionReason(d({ tag: "dolly zoom", accessibility: 1 })), "jargon");

// Real-world proper nouns survive (the whole point of "film-specific only").
eq("twinkie passes", rejectionReason(d({ tag: "twinkie" })), null);
eq("fedex passes", rejectionReason(d({ tag: "fedex" })), null);

// Other gates.
eq("shark -> giveaway", rejectionReason(d({ is_giveaway: true })), "giveaway");
eq("twist -> spoiler", rejectionReason(d({ is_spoiler: true })), "spoiler");
eq("low salience -> obscure", rejectionReason(d({ salience: 2 })), "obscure");
eq("single source -> obscure", rejectionReason(d({ sources: ["fandom.com"] })), "obscure");

// Tally + survivors across a mixed pool.
const pool = [
  d({ tag: "bigger boat" }), // pass
  d({ tag: "mayor" }), // pass
  d({ tag: "chum" }), // pass
  d({ tag: "amity island", is_film_specific: true }),
  d({ tag: "dolly zoom", accessibility: 1 }),
  d({ tag: "shark", is_giveaway: true }),
  d({ tag: "rare prop", sources: ["onesite.com"] }),
];
const out = filterDetails(pool);
eq("3 survivors", out.usable.length, 3);
eq("drop tally", out.dropped, {
  giveaway: 1,
  spoiler: 0,
  film_specific: 1,
  jargon: 1,
  obscure: 1,
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
