// Strategy-driven assembly for the experiment. Reuses the deck-builder's research
// (makeClient/researchFilm) but assembles under an arbitrary SECRET strategy rule
// instead of our one fixed philosophy.
import { GoogleGenAI, ServiceTier } from "@google/genai";
import type { RankedDetail } from "../../src/types.js";
import type { Strategy } from "./strategies.js";

const SERVICE_TIER =
  (process.env.DECK_TIER ?? "flex").toLowerCase() === "standard"
    ? ServiceTier.STANDARD
    : ServiceTier.FLEX;

// Gemini may reject additionalProperties:false; strip it (it constrains to the
// schema regardless). Mirrors the helper in the deck-builder's gemini.ts.
function geminiSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(geminiSchema);
  if (schema && typeof schema === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(schema as Record<string, unknown>)) {
      if (k === "additionalProperties") continue;
      out[k] = geminiSchema(v);
    }
    return out;
  }
  return schema;
}

function parseJson<T>(text: string | undefined, ctx: string): T {
  if (!text) throw new Error(`${ctx}: empty model response.`);
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned) as T;
  } catch (e) {
    throw new Error(`${ctx}: bad JSON (${(e as Error).message})\n---\n${cleaned.slice(0, 400)}`);
  }
}

const ASSEMBLY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    clues: {
      type: "array",
      description: "Exactly three clues, each 1-2 words.",
      items: { type: "string" },
    },
    accepts: {
      type: "array",
      description: "Alternate acceptable answers (lowercase). May be empty.",
      items: { type: "string" },
    },
    notes: { type: "string", description: "One-line rationale (analysis aid)." },
  },
  required: ["clues", "accepts", "notes"],
} as const;

interface RawAssembly {
  clues: string[];
  accepts: string[];
  notes: string;
}

const SYSTEM = `You build a single THREE-CLUE puzzle for a movie-guessing game. Players see clues
1 and 2, guess, then see clue 3 and guess again.

UNIVERSAL RULES (apply to every strategy):
- Exactly THREE clues, each 1-2 words, Title Case.
- NEVER use a word from the film's title or an obvious synonym.
- Copyright: use REWORDED facts, never verbatim quotes or trivia text.
- Do NOT reveal a major plot twist that ruins a first watch.
- Choose only from the provided detail pool.

You will be given ONE SELECTION RULE describing how to choose and order the three
clues. Follow it precisely even if it differs from how you'd normally do it. Return
ONLY the structured object.`;

export async function assembleWithStrategy(
  client: GoogleGenAI,
  model: string,
  title: string,
  pool: RankedDetail[],
  strategy: Strategy,
): Promise<RawAssembly> {
  const resp = await client.models.generateContent({
    model,
    contents: `Film: "${title}"\n\nSELECTION RULE (follow exactly):\n${strategy.instruction}\n\nDetail pool (JSON):\n${JSON.stringify(
      pool,
      null,
      2,
    )}`,
    config: {
      systemInstruction: SYSTEM,
      responseMimeType: "application/json",
      responseJsonSchema: geminiSchema(ASSEMBLY_SCHEMA),
      serviceTier: SERVICE_TIER,
    },
  });
  return parseJson<RawAssembly>(resp.text, `assemble:${title}:${strategy.id}`);
}
