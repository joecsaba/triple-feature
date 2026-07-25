// Gemini client wrapper for the two pipeline calls.
// Mirrors the prior provider wrapper's interface so deck-builder.ts is unchanged
// except for the import path. Only this file + schema.ts are provider-specific.
import { GoogleGenAI, ServiceTier } from "@google/genai";
import { RESEARCH_SYSTEM, ASSEMBLY_SYSTEM } from "./prompts.js";
import { RESEARCH_SCHEMA, ASSEMBLY_SCHEMA } from "./schema.js";
import type { AssemblyResult, RankedDetail, ResearchResult } from "./types.js";

export const DEFAULT_MODEL = process.env.DECK_MODEL ?? "gemini-2.5-pro";

// Flex service tier = ~50% off vs standard, async-ish latency (this is a batch
// build, so latency is fine). Set DECK_TIER=standard to override.
export const SERVICE_TIER =
  (process.env.DECK_TIER ?? "flex").toLowerCase() === "standard"
    ? ServiceTier.STANDARD
    : ServiceTier.FLEX;

export function makeClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error("Set GEMINI_API_KEY (or GOOGLE_API_KEY).");
  return new GoogleGenAI({ apiKey });
}

/**
 * Gemini constrains output to the schema, so `additionalProperties` is redundant
 * and its `false` value is the keyword most likely to be rejected by Gemini's
 * schema processor. Strip it recursively. (schema.ts keeps it for clarity and
 * reuse with stricter validators.)
 */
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

export function parseJson<T>(text: string | undefined, ctx: string): T {
  if (!text) throw new Error(`${ctx}: empty model response.`);
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned) as T;
  } catch (e) {
    throw new Error(`${ctx}: bad JSON (${(e as Error).message})\n---\n${cleaned.slice(0, 500)}`);
  }
}

/** Best-effort source domains from Gemini's grounding metadata. */
function groundingDomains(resp: {
  candidates?: Array<{ groundingMetadata?: unknown }>;
}): string[] {
  const meta = resp.candidates?.[0]?.groundingMetadata as
    | { groundingChunks?: Array<{ web?: { uri?: string } }> }
    | undefined;
  const domains = new Set<string>();
  for (const c of meta?.groundingChunks ?? []) {
    const uri = c.web?.uri;
    if (!uri) continue;
    try {
      domains.add(new URL(uri).hostname.replace(/^www\./, ""));
    } catch {
      /* non-URL chunk */
    }
  }
  return [...domains];
}

/**
 * Stage 1-3: research a film with Google Search grounding.
 * Grounding and a forced response schema can't be combined in one call, so:
 *   call 1 -> grounded research prose (googleSearch tool, no schema)
 *   call 2 -> structured object (responseJsonSchema, no tool)
 * Gemini runs the whole search loop server-side in call 1 (no client tool loop).
 */
export async function researchFilm(
  client: GoogleGenAI,
  model: string,
  title: string,
): Promise<ResearchResult> {
  const grounded = await client.models.generateContent({
    model,
    contents: `Research the film "${title}". Search the fan-detail layer — PRIORITIZE Reddit and fan-forum discussion threads (r/movies, film-specific subs, "favorite scene" and "small detail" threads), plus per-scene/object fan pages, TV Tropes memorable pages, "details you missed" listicles, and IMDb trivia — then gather and rank 10-20 memorable details per the workflow. Also determine the film's player-facing genre and whether it won an Academy Award. List the source domains you used.`,
    config: {
      systemInstruction: RESEARCH_SYSTEM,
      tools: [{ googleSearch: {} }],
      serviceTier: SERVICE_TIER,
    },
  });

  const structured = await client.models.generateContent({
    model,
    contents: [
      { role: "user", parts: [{ text: `Research findings for "${title}":` }] },
      { role: "model", parts: [{ text: grounded.text ?? "" }] },
      {
        role: "user",
        parts: [
          {
            text: "Now return the structured research object: the full ranked detail pool (10-20 items), recognizability, genre, oscar_winner, and source domains. Do not search again.",
          },
        ],
      },
    ],
    config: {
      systemInstruction: RESEARCH_SYSTEM,
      responseMimeType: "application/json",
      responseJsonSchema: geminiSchema(RESEARCH_SCHEMA),
      serviceTier: SERVICE_TIER,
    },
  });

  const result = parseJson<ResearchResult>(structured.text, `research:${title}`);
  result.title ||= title;
  result.sources = [
    ...new Set([...(result.sources ?? []), ...groundingDomains(grounded)]),
  ];
  return result;
}

/** Stage 4 & 6: assemble the ordered triple from the ranked pool. */
export async function assembleTriple(
  client: GoogleGenAI,
  model: string,
  title: string,
  details: RankedDetail[],
  avoidTags: string[] = [],
  feedback = "",
): Promise<AssemblyResult> {
  const avoidLine = avoidTags.length
    ? `\n\nAVOID these specific tags (they collided with another film): ${avoidTags.join(", ")}.`
    : "";
  const feedbackLine = feedback ? `\n\n${feedback}` : "";

  const resp = await client.models.generateContent({
    model,
    contents: `Film: "${title}"\n\nRanked detail pool (JSON):\n${JSON.stringify(
      details,
      null,
      2,
    )}${avoidLine}${feedbackLine}\n\nAssemble the best weakest->strongest triple.`,
    config: {
      systemInstruction: ASSEMBLY_SYSTEM,
      responseMimeType: "application/json",
      responseJsonSchema: geminiSchema(ASSEMBLY_SCHEMA),
      serviceTier: SERVICE_TIER,
    },
  });

  return parseJson<AssemblyResult>(resp.text, `assembly:${title}`);
}
