#!/usr/bin/env -S npx tsx
// Assertions for the blind solver's outcome logic, using a scripted fake client
// (no API calls). Run: npm run test:solver
import { probeBreadth, solveBlind, MIN_BREADTH, type SolverClient } from "./solver.js";

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass++;
  } else {
    fail++;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/** A client that returns the given guesses in order and records the prompts. */
function scripted(guesses: string[]): { client: SolverClient; prompts: string[] } {
  let i = 0;
  const prompts: string[] = [];
  const client: SolverClient = {
    models: {
      async generateContent({ contents }) {
        prompts.push(contents);
        const guess = guesses[Math.min(i++, guesses.length - 1)];
        return { text: JSON.stringify({ guess, alternates: ["Other Film"], confidence: 55 }) };
      },
    },
  };
  return { client, prompts };
}

const CLUES: [string, string, string] = ["Library", "Twinkie", "Marshmallow"];

// Solved on clues 1+2: one call, outcome solved_2.
{
  const { client, prompts } = scripted(["Ghostbusters"]);
  const r = await solveBlind(client, "m", CLUES, "Ghostbusters", ["ghost busters"]);
  check("solved_2 outcome", r.outcome === "solved_2", r.outcome);
  check("solved_2 makes one call", prompts.length === 1, String(prompts.length));
  check("solved_2 stage correct", r.stages.length === 1 && r.stages[0].correct);
  check("stage2 hides clue 3", !prompts[0].includes("Marshmallow"));
}

// Wrong then right: two calls, outcome solved_3, clue 3 + wrong guess in prompt 2.
{
  const { client, prompts } = scripted(["The Mummy", "Ghostbusters"]);
  const r = await solveBlind(client, "m", CLUES, "Ghostbusters", []);
  check("solved_3 outcome", r.outcome === "solved_3", r.outcome);
  check("solved_3 makes two calls", prompts.length === 2, String(prompts.length));
  check("stage3 shows clue 3", prompts[1].includes("Marshmallow"));
  check("stage3 names the wrong guess", prompts[1].includes("The Mummy"));
  check("stages recorded", r.stages.length === 2 && !r.stages[0].correct && r.stages[1].correct);
}

// Wrong twice: outcome missed.
{
  const { client } = scripted(["The Mummy", "Zombieland"]);
  const r = await solveBlind(client, "m", CLUES, "Ghostbusters", []);
  check("missed outcome", r.outcome === "missed", r.outcome);
  check("missed has two stages", r.stages.length === 2);
}

// Forgiving matcher applies: typo + leading article still counts.
{
  const { client } = scripted(["the ghstbusters"]);
  const r = await solveBlind(client, "m", CLUES, "Ghostbusters", []);
  check("fuzzy guess accepted", r.outcome === "solved_2", r.outcome);
}

// Accepts list applies.
{
  const { client } = scripted(["Indiana Jones"]);
  const r = await solveBlind(
    client,
    "m",
    ["Whip", "Melting Faces", "Warehouse Crate"],
    "Raiders of the Lost Ark",
    ["indiana jones"],
  );
  check("accepts alias accepted", r.outcome === "solved_2", r.outcome);
}

// Confidence is clamped to 0-100.
{
  const client: SolverClient = {
    models: {
      async generateContent() {
        return { text: JSON.stringify({ guess: "Nope", alternates: [], confidence: 900 }) };
      },
    },
  };
  const r = await solveBlind(client, "m", CLUES, "Ghostbusters", []);
  check("confidence clamped", r.stages[0].confidence === 100, String(r.stages[0].confidence));
}

// --- breadth probe -----------------------------------------------------------

function breadthClient(films: string[], isSignature: boolean): SolverClient {
  return {
    models: {
      async generateContent() {
        return { text: JSON.stringify({ films, is_signature: isSignature }) };
      },
    },
  };
}

// Broad generic noun: many films, not a signature -> passes.
{
  const many = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const r = await probeBreadth(breadthClient(many, false), "m", "Wristwatch");
  check("broad clue passes", r.broad, `films=${r.films.length}`);
}

// One-film signature phrase fails even with a padded film list.
{
  const many = ["A", "B", "C", "D", "E", "F"];
  const r = await probeBreadth(breadthClient(many, true), "m", "Royale With Cheese");
  check("signature phrase fails", !r.broad);
}

// Too few plausible films fails.
{
  const r = await probeBreadth(breadthClient(["A", "B"], false), "m", "Bone Organ");
  check("narrow clue fails", !r.broad, `MIN_BREADTH=${MIN_BREADTH}`);
}

// Duplicate films are not double-counted.
{
  const dupes = ["A", "A", "A", "B", "B", "C", "C", "C"];
  const r = await probeBreadth(breadthClient(dupes, false), "m", "Corn");
  check("dupes collapse", r.films.length === 3 && !r.broad, `films=${r.films.length}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
