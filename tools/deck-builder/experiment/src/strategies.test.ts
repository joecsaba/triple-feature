#!/usr/bin/env -S npx tsx
// Sanity checks on the strategy set itself.
import { STRATEGIES, byId } from "./strategies.js";

let pass = 0, fail = 0;
const ok = (label: string, cond: boolean) => { cond ? pass++ : (fail++, console.error(`  ✗ ${label}`)); };

ok("exactly 22 strategies", STRATEGIES.length === 22);
ok("ids unique", new Set(STRATEGIES.map(s => s.id)).size === STRATEGIES.length);
ok("ids well-formed", STRATEGIES.every(s => /^S\d{2}$/.test(s.id)));
ok("all have instruction", STRATEGIES.every(s => s.instruction.trim().length > 20));
ok("all have name+hypothesis", STRATEGIES.every(s => s.name && s.hypothesis));
ok("byId works", byId("S01")?.name.includes("tight-connection") === true);
ok("byId miss -> undefined", byId("S99") === undefined);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
