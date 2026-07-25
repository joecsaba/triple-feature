// JSON Schemas for structured output. Passed to Gemini via
// config.responseJsonSchema (with responseMimeType "application/json").
// Numeric/string-length bounds aren't enforced by the schema — validate in code.
// gemini.ts strips `additionalProperties` before sending; if responseJsonSchema
// ever errors, fall back to Gemini's responseSchema (OpenAPI subset / Type enum).

import { GENRES } from "./types.js";

export const RESEARCH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: { type: "string" },
    recognizability: {
      type: "integer",
      description:
        "1-5 estimate of how widely the film is seen / culturally absorbed. <3 means consider deep-cut mode.",
    },
    genre: {
      type: "string",
      enum: [...GENRES],
      description:
        "The single best player-facing genre label (shown as 'Name this <genre>'). Pick the one an ordinary viewer would use: an animated film for families is 'Animated Family Movie' even if it is also a comedy.",
    },
    oscar_winner: {
      type: "boolean",
      description:
        "True if the film WON at least one Academy Award (any competitive category).",
    },
    details: {
      type: "array",
      description:
        "10-20 candidate memorable details, each reworded as an original fact (never verbatim trivia text).",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          detail: {
            type: "string",
            description: "Short reworded fact, e.g. 'dropped candy bar'.",
          },
          tag: {
            type: "string",
            description:
              "Canonical lowercase 1-2 word tag for the collision index, e.g. 'candy bar'.",
          },
          salience: {
            type: "integer",
            description:
              "1-5: how often this recurred across independent fan sources (5 = nearly every source).",
          },
          obliqueness: {
            type: "integer",
            description:
              "1-5: how NON-obvious it is (5 = very oblique; 1 = the poster moment).",
          },
          accessibility: {
            type: "integer",
            description:
              "1-5: how easily a NORMAL viewer (not a film buff) could name this. Film-craft jargon like 'dolly zoom' is 1-2 even if iconic; a plain memorable thing like 'a bigger boat' is 5.",
          },
          is_film_specific: {
            type: "boolean",
            description:
              "True if it is a proper noun INVENTED for this film (a place/character/object name unique to it), e.g. 'Amity Island', 'Zoltar', 'Iocane'. These are giveaways. Real-world proper nouns like 'Twinkie' or 'FedEx' are NOT film-specific (set false).",
          },
          is_giveaway: {
            type: "boolean",
            description:
              "True if this is THE single iconic word / title word that ends the game instantly.",
          },
          is_spoiler: {
            type: "boolean",
            description: "True if it ruins a first-time watch.",
          },
          sources: {
            type: "array",
            description:
              "The independent sources you actually saw this detail in (domain or page label). List every distinct one — a detail in only one source is too obscure to use.",
            items: { type: "string" },
          },
        },
        required: [
          "detail",
          "tag",
          "salience",
          "obliqueness",
          "accessibility",
          "is_film_specific",
          "is_giveaway",
          "is_spoiler",
          "sources",
        ],
      },
    },
    sources: {
      type: "array",
      description: "Domains consulted, e.g. ['fandom.com','screenrant.com'].",
      items: { type: "string" },
    },
  },
  required: ["title", "recognizability", "genre", "oscar_winner", "details", "sources"],
} as const;

export const ASSEMBLY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    clues: {
      type: "array",
      description:
        "Exactly three clues (each 1-2 words), ordered weakest -> strongest.",
      items: { type: "string" },
    },
    tags: {
      type: "array",
      description: "Three canonical tags aligned to the three clues.",
      items: { type: "string" },
    },
    accepts: {
      type: "array",
      description:
        "Alternate acceptable answers (lowercase), e.g. ['indiana jones'] for Raiders. May be empty.",
      items: { type: "string" },
    },
    difficulty: {
      type: "string",
      enum: ["easy", "medium", "hard"],
    },
    connection: {
      type: "string",
      description:
        "How clues 1 and 2 relate to each other INSIDE the film (same scene, character relationship, or interacting objects), e.g. 'both are the two lead toys' or 'the necklace is what's drawn in the painting'.",
    },
    notes: {
      type: "string",
      description: "One-line rationale for the ordering and choice.",
    },
  },
  required: ["clues", "tags", "accepts", "difficulty", "connection", "notes"],
} as const;
