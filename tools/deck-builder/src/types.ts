// Shared types for the deck-builder pipeline.

// Player-facing genre labels, written to read naturally as "Name this <genre>"
// (the round-3 genre-hint experiment). Genre is also a difficulty lever: concrete-
// imagery genres (animated/family) clue far better than abstract drama.
export const GENRES = [
  "Animated Family Movie",
  "Family Movie",
  "Comedy",
  "Romantic Comedy",
  "Action Movie",
  "Superhero Movie",
  "Sci-Fi Movie",
  "Fantasy Movie",
  "Horror Movie",
  "Thriller",
  "Crime Movie",
  "Drama",
  "Musical",
  "Sports Movie",
  "War Movie",
  "Western",
] as const;
export type Genre = (typeof GENRES)[number];

/** A finished puzzle as it appears in movies.json (app-facing shape). */
export interface Puzzle {
  id: number;
  title: string;
  clues: [string, string, string]; // ordered weakest -> strongest
  accepts: string[];
  difficulty: Difficulty;
  genre: Genre;
  oscar_winner: boolean; // won at least one Academy Award (packs / hint flavor)
  researched: boolean;
  // --- pipeline metadata (kept in movies.json; the app ignores extra keys) ---
  detail_tags: string[]; // canonical tags used for the collision index
  detail_sources: string[]; // domains the facts came from (provenance)
  connection?: string; // how clues 1 & 2 relate inside the film (review aid)
  solve_rate: number | null; // filled from live play later
  // Blind-solver gate result (round-3 validated: a "missed" from the strong model
  // reliably means too-hard-for-humans; a solve does NOT mean human-gettable).
  solver_outcome?: "solved_2" | "solved_3" | "missed";
  solver_guesses?: string[]; // the solver's guess sequence (review aid)
  breadth_flag?: string[]; // clues still too specific alone after retries (review)
}

export type Difficulty = "easy" | "medium" | "hard";

/** A ranked detail harvested + filtered during research (Stages 1-3). */
export interface RankedDetail {
  detail: string; // short reworded fact, e.g. "dropped candy bar"
  tag: string; // canonical lowercase tag for the collision index, e.g. "candy bar"
  salience: number; // 1-5, how often it recurred across independent sources
  obliqueness: number; // 1-5, higher = less of a giveaway (5 = very oblique)
  // 1-5, how legible to a NORMAL audience (not a film buff). Low = jargon a player
  // can't name even though they remember the thing, e.g. "dolly zoom". Distinct
  // from obliqueness: "dolly zoom" is oblique (good) but inaccessible (bad).
  accessibility: number;
  // True if the term is a proper noun INVENTED for this film (place/character/
  // object name that exists nowhere else): "Amity Island", "Zoltar", "Iocane".
  // These map to exactly one film => instant giveaways. Real-world proper nouns
  // ("Twinkie", "FedEx", "Harvard") are NOT film-specific and stay allowed.
  is_film_specific: boolean;
  is_giveaway: boolean; // true if this is THE poster moment / title word
  is_spoiler: boolean; // true if it ruins a first watch
  // Independent sources this detail was actually seen in (domains/page labels).
  // Length is the salience floor — a detail in only one source is too obscure.
  sources: string[];
}

/** Output of the research call (Stages 0-3). */
export interface ResearchResult {
  title: string;
  recognizability: number; // 1-5 estimate; <3 => consider deep-cut, flag it
  genre: Genre;
  oscar_winner: boolean;
  details: RankedDetail[];
  sources: string[]; // domains consulted
}

/** Output of the assembly call (Stages 4 & 6). */
export interface AssemblyResult {
  clues: [string, string, string];
  tags: [string, string, string]; // canonical tags aligned to the three clues
  accepts: string[];
  difficulty: Difficulty;
  connection: string; // how clues 1 & 2 relate inside the film (the "aha" link)
  notes: string; // one-line rationale (weakest->strongest reasoning)
}

/** A film to research, optionally with a fixed id/answer hints. `genre` and
 * `oscar_winner` are hand overrides that win over the model's research
 * classification (survives rebuilds, unlike patching the output JSON). */
export interface FilmInput {
  title: string;
  id?: number;
  accepts?: string[];
  genre?: Genre;
  oscar_winner?: boolean;
}
