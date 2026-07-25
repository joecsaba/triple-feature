#!/usr/bin/env -S npx tsx
import { isMatch, norm } from "./matcher.js";

let pass = 0, fail = 0;
const ok = (label: string, cond: boolean) => { cond ? pass++ : (fail++, console.error(`  ✗ ${label}`)); };

ok("exact", isMatch("Jaws", "Jaws"));
ok("case-insensitive", isMatch("JAWS", "Jaws"));
ok("strips leading article", isMatch("matrix", "The Matrix"));
ok("article both sides", isMatch("the matrix", "Matrix"));
ok("typo within tol (long)", isMatch("Jurassic Park", "Jurassic Pork"));
ok("accepts alias", isMatch("indiana jones", "Raiders of the Lost Ark", ["indiana jones"]));
ok("punctuation ignored", isMatch("WALL-E", "WALLE", ["wall e"]));
ok("reject empty", !isMatch("", "Jaws"));
ok("reject wrong", !isMatch("Star Wars", "Jaws"));
ok("short title strict tol", !isMatch("cars", "Up")); // far apart, must reject
ok("norm basic", norm("The  Lion-King!") === "lion king" || norm("The  Lion-King!") === "lionking");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
