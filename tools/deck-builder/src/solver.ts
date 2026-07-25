// Blind puzzle solver — the behavioral difficulty probe.
// Plays a puzzle exactly like a player: sees clues 1+2, guesses; if wrong, sees
// clue 3, guesses again. NO web search (a player can't search mid-round) — the
// model answers from its own film knowledge. The guess is scored with the same
// forgiving matcher the game uses.
//
// Why this exists: round 3 proved that PROMPTING for a 50-70% solve band fails
// (25% actual). Difficulty needs a measurement gate, not instructions. The solver
// gives an authoring-time behavioral read: if a strong model can't solve the
// puzzle even on clue 3, a human almost certainly can't either -> too hard.
// The reverse direction (model solves != human solves) is calibrated per-persona
// against the human outcomes from the experiment rounds (see experiment/solve-test).
import { isMatch } from "./matcher.js";
import { parseJson, SERVICE_TIER } from "./gemini.js";

export type SolverPersona = "expert" | "casual";
export type SolverOutcome = "solved_2" | "solved_3" | "missed";

export interface SolverStage {
  cluesShown: string[];
  guess: string;
  alternates: string[];
  confidence: number; // 0-100, self-reported
  correct: boolean;
}

export interface SolveResult {
  outcome: SolverOutcome;
  stages: SolverStage[]; // one entry per guess (1 if solved on clue 2, else 2)
}

/** Structural subset of GoogleGenAI the solver needs — lets tests inject a fake. */
export interface SolverClient {
  models: {
    generateContent(req: {
      model: string;
      contents: string;
      config?: Record<string, unknown>;
    }): Promise<{ text?: string }>;
  };
}

const GUESS_SCHEMA = {
  type: "object",
  properties: {
    guess: { type: "string", description: "Your single best guess: the film's title." },
    alternates: {
      type: "array",
      description: "Up to 3 other titles you seriously considered (may be empty).",
      items: { type: "string" },
    },
    confidence: {
      type: "integer",
      description: "0-100: how confident you are that `guess` is the film.",
    },
  },
  required: ["guess", "alternates", "confidence"],
};

const RULES = `You are playing a movie-guessing game. A puzzle is three short text clues
(each 1-2 words) that together point to exactly ONE film. Each clue names a real detail
from the film (an object, scene, line, or character trait) — clue 1 is the most ambiguous,
clue 3 the most specific. Answer from memory only.`;

const PERSONAS: Record<SolverPersona, string> = {
  expert: `${RULES}

You are a film buff with deep knowledge of movies across every decade and genre. Reason
carefully about which single film all the clues share.`,
  casual: `${RULES}

You are an AVERAGE CASUAL moviegoer, not a film buff. You know mainstream hits, big
franchises, and famous family films; you remember famous scenes and catchphrases, not
trivia or production details. If a clue would only be recognized by a film buff, it does
not help you. Guess what an ordinary person would guess — prefer well-known films over
obscure ones, and report LOW confidence when the clues don't ring a bell.`,
};

interface RawGuess {
  guess: string;
  alternates?: string[];
  confidence?: number;
}

async function askGuess(
  client: SolverClient,
  model: string,
  persona: SolverPersona,
  prompt: string,
  ctx: string,
): Promise<RawGuess> {
  const resp = await client.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction: PERSONAS[persona],
      responseMimeType: "application/json",
      responseJsonSchema: GUESS_SCHEMA,
      serviceTier: SERVICE_TIER,
    },
  });
  return parseJson<RawGuess>(resp.text, ctx);
}

function toStage(cluesShown: string[], raw: RawGuess, correct: boolean): SolverStage {
  return {
    cluesShown,
    guess: raw.guess ?? "",
    alternates: (raw.alternates ?? []).slice(0, 3),
    confidence: Math.max(0, Math.min(100, Math.round(raw.confidence ?? 0))),
    correct,
  };
}

// ---------------------------------------------------------------------------
// Breadth probe — the "broad alone" gate. A single clue in isolation must fit
// MANY films; if the phrase is a famous one-film signature (quote, catchphrase,
// moniker, invented term) or only fits a handful of films, it's a fingerprint,
// not a clue. ("Wristwatch" passes; "Royale With Cheese" fails.)
// ---------------------------------------------------------------------------

/** A clue passes breadth when it evokes at least this many distinct films. */
export const MIN_BREADTH = Number(process.env.MIN_BREADTH ?? 5);

export interface BreadthResult {
  clue: string;
  films: string[];
  isSignature: boolean;
  broad: boolean; // !isSignature && films.length >= MIN_BREADTH
}

const BREADTH_SCHEMA = {
  type: "object",
  properties: {
    films: {
      type: "array",
      description:
        "Up to 15 DIFFERENT well-known films in which this thing plausibly appears or which it brings to mind. Be generous but honest — only films where the association is plausible.",
      items: { type: "string" },
    },
    is_signature: {
      type: "boolean",
      description:
        "True if this exact word/phrase is a famous SIGNATURE of one specific film — a quote, catchphrase, character nickname, or term invented by that film — such that hearing it instantly identifies the film.",
    },
  },
  required: ["films", "is_signature"],
};

export async function probeBreadth(
  client: SolverClient,
  model: string,
  clue: string,
): Promise<BreadthResult> {
  const resp = await client.models.generateContent({
    model,
    contents: `A movie-guessing game uses short text clues. Candidate clue: "${clue}"\n\nList up to 15 different well-known films this could plausibly belong to or evoke, and judge whether the phrase is a famous signature of one specific film.`,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: BREADTH_SCHEMA,
      serviceTier: SERVICE_TIER,
    },
  });
  const raw = parseJson<{ films?: string[]; is_signature?: boolean }>(
    resp.text,
    `breadth:${clue}`,
  );
  const films = [...new Set((raw.films ?? []).map((f) => f.trim()).filter(Boolean))];
  const isSignature = raw.is_signature ?? false;
  return { clue, films, isSignature, broad: !isSignature && films.length >= MIN_BREADTH };
}

/**
 * Play one puzzle blind. `title` + `accepts` are used ONLY to score the guesses
 * (server-side, like the game) — they are never shown to the model.
 */
export async function solveBlind(
  client: SolverClient,
  model: string,
  clues: [string, string, string],
  title: string,
  accepts: string[],
  persona: SolverPersona = "casual",
): Promise<SolveResult> {
  const [c1, c2, c3] = clues;

  const first = await askGuess(
    client,
    model,
    persona,
    `Clue 1: "${c1}"\nClue 2: "${c2}"\n\nYou have not seen clue 3 yet. What film is this? Give your single best guess.`,
    `solver:${title}:stage2`,
  );
  const firstCorrect = isMatch(first.guess ?? "", title, accepts);
  const stages: SolverStage[] = [toStage([c1, c2], first, firstCorrect)];
  if (firstCorrect) return { outcome: "solved_2", stages };

  const second = await askGuess(
    client,
    model,
    persona,
    `Clue 1: "${c1}"\nClue 2: "${c2}"\n\nYou guessed "${first.guess}" — that was WRONG.\n\nClue 3 (the most specific): "${c3}"\n\nConsidering all three clues together, what film is this? Do not repeat your wrong guess.`,
    `solver:${title}:stage3`,
  );
  const secondCorrect = isMatch(second.guess ?? "", title, accepts);
  stages.push(toStage([c1, c2, c3], second, secondCorrect));
  return { outcome: secondCorrect ? "solved_3" : "missed", stages };
}
