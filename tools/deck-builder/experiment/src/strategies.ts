// The 20 secret clue-assembly strategies under test.
//
// Each receives the SAME researched detail pool and emits the SAME output shape
// (3 clues + accepts) — only the SELECTION INSTRUCTION differs. That isolation is
// what makes the blind A/B valid: the only variable a player's rating reflects is
// the strategy. `name`/`hypothesis` are for analysis ONLY and are never sent to the
// browser.
//
// The spectrum deliberately spans from our current tight-connection rule, through
// deliberately-unconnected variants, to single-dimension and themed approaches, so
// the ratings tell us what actually plays well rather than what we assumed.

export interface Strategy {
  id: string; // stable, neutral id stored with each puzzle (e.g. "S01")
  name: string; // human label — SECRET, analysis only
  hypothesis: string; // what we expect; SECRET, analysis only
  instruction: string; // the selection rule injected into the assembly prompt
}

export const STRATEGIES: Strategy[] = [
  {
    id: "S01",
    name: "tight-connection (current)",
    hypothesis: "Our current rule: a concrete clue1↔2 link should feel like a real puzzle.",
    instruction:
      "Pick three details. Clues 1 and 2 MUST share a concrete PHYSICAL or SAME-SCENE link (one is part of the other, they interact, or they're a shown character pairing) — NOT a mere theme. Order weakest -> strongest; clue 3 is the accessible closer that snaps the film into focus.",
  },
  {
    id: "S02",
    name: "deliberately-unrelated pair",
    hypothesis: "Two unconnected details may feel like scattershot trivia, not a puzzle.",
    instruction:
      "Pick three details where clues 1 and 2 are deliberately UNRELATED to each other inside the film (different scenes, no interaction). Clue 3 is the detail that ties them together. Order weakest -> strongest.",
  },
  {
    id: "S03",
    name: "three unrelated key things",
    hypothesis: "Three strong-but-unconnected facts; test pure breadth with no narrative glue.",
    instruction:
      "Pick three KEY but mutually UNRELATED details — three separate memorable things from across the whole film, with no connection to each other and no deliberate difficulty ordering.",
  },
  {
    id: "S04",
    name: "characters only",
    hypothesis: "All-character clues may over-index on cast knowledge.",
    instruction:
      "Pick three details that are each about CHARACTERS or people in the film (roles, traits, relationships, or what someone does) — no objects or places. Order weakest -> strongest.",
  },
  {
    id: "S05",
    name: "objects/props only",
    hypothesis: "All-object clues are concrete and visual; may be the sweet spot.",
    instruction:
      "Pick three details that are each a physical OBJECT or PROP seen in the film — no characters, no abstract ideas. Order weakest -> strongest.",
  },
  {
    id: "S06",
    name: "settings/locations",
    hypothesis: "Place-based clues test setting recall.",
    instruction:
      "Pick three details that are each a SETTING or LOCATION in the film (where scenes happen). Avoid any place name invented for the film. Order weakest -> strongest.",
  },
  {
    id: "S07",
    name: "paraphrased lines",
    hypothesis: "Quote-derived clues may be the most fun and memorable.",
    instruction:
      "Pick three details each derived from a MEMORABLE LINE or piece of dialogue, REWORDED into 1-2 plain words (never copy the quote verbatim). Order weakest -> strongest.",
  },
  {
    id: "S08",
    name: "emotional beats",
    hypothesis: "Feeling-based clues may be too abstract to name.",
    instruction:
      "Pick three details that each capture an EMOTIONAL BEAT or moment (a feeling, a turning point) rendered as 1-2 words. Order weakest -> strongest.",
  },
  {
    id: "S09",
    name: "pure difficulty ramp",
    hypothesis: "Maximal broad->specific spread, ignoring connection entirely.",
    instruction:
      "Pick three details purely by AMBIGUITY SPREAD: clue 1 fits very many films, clue 2 fewer, clue 3 narrows to this one. Maximize the broad->specific ramp; ignore whether they relate.",
  },
  {
    id: "S10",
    name: "all-oblique (hard)",
    hypothesis: "Three maximally oblique details — expert tier; likely rated too hard.",
    instruction:
      "Pick the three MOST OBLIQUE details in the pool — deep-cut things only a real fan would catch. Do not make it easy.",
  },
  {
    id: "S11",
    name: "all-iconic (easy)",
    hypothesis: "Three most-iconic details — likely rated too easy / giveaway.",
    instruction:
      "Pick the three MOST ICONIC, most-recognized details in the pool — the things almost everyone remembers. Prioritize recognizability over challenge.",
  },
  {
    id: "S12",
    name: "poster-moment closer",
    hypothesis: "Oblique 1-2 then THE iconic giveaway as clue 3 — does the giveaway ruin it?",
    instruction:
      "Clues 1 and 2 are oblique, lesser-known details. Clue 3 is deliberately THE single most iconic 'poster moment' of the film (the giveaway). Order weakest -> strongest.",
  },
  {
    id: "S13",
    name: "genre misdirection",
    hypothesis: "Clues that imply the wrong genre/film until clue 3 corrects.",
    instruction:
      "Pick clues 1 and 2 so that together they MISLEAD — they suggest a different genre or a different likely film. Clue 3 corrects the misdirection and reveals the real one. Order weakest -> strongest.",
  },
  {
    id: "S14",
    name: "opening act only",
    hypothesis: "Details confined to the first act; tests early-film memory.",
    instruction:
      "Pick three details that all occur in the FIRST ACT / opening of the film only. Order weakest -> strongest.",
  },
  {
    id: "S15",
    name: "climax only",
    hypothesis: "Details from the climax; may skew toward spoilers/iconic endings.",
    instruction:
      "Pick three details that all occur during the CLIMAX or finale of the film (without naming the literal ending twist). Order weakest -> strongest.",
  },
  {
    id: "S16",
    name: "sensory/color motifs",
    hypothesis: "Visual/color/sound motifs; atmospheric but maybe vague.",
    instruction:
      "Pick three details that are SENSORY motifs — a recurring color, a sound, a visual image. Order weakest -> strongest.",
  },
  {
    id: "S17",
    name: "supporting/minor details",
    hypothesis: "Deliberately avoid the leads/main plot; background details only.",
    instruction:
      "Pick three details about SUPPORTING characters or BACKGROUND moments — deliberately avoid the main plot and lead characters. Order weakest -> strongest.",
  },
  {
    id: "S18",
    name: "numbers/quantities",
    hypothesis: "Number-bearing details (counts, times) — narrow niche.",
    instruction:
      "Pick three details that each involve a NUMBER or QUANTITY (a count, a time, an amount) from the film, as 1-2 words. If fewer than three exist, fill with the most number-adjacent details. Order weakest -> strongest.",
  },
  {
    id: "S19",
    name: "thematic symbols",
    hypothesis: "Symbolic/thematic motifs — risk of being too abstract.",
    instruction:
      "Pick three details that function as SYMBOLS or thematic motifs in the film (objects or images that carry meaning). Order weakest -> strongest.",
  },
  {
    id: "S20",
    name: "two-iconic + one-oblique",
    hypothesis: "Front-load recognizability, end on a twist of obscurity — inverse ramp.",
    instruction:
      "Clues 1 and 2 are two fairly ICONIC details (recognizable). Clue 3 is a deliberately OBLIQUE deep-cut that rewards true fans. This inverts the usual ramp.",
  },
  // --- Round 3: CALIBRATED versions of the round-2 winners. Same coherence, but
  // tuned for the 50-70% solve band + the round-1 "vivid phrasing" craft lesson. ---
  {
    id: "S21",
    name: "tight-connection CALIBRATED",
    hypothesis: "Tight-connection won round 2 but sat at the 50% solve floor; calibrating difficulty + vivid phrasing should push enjoyment up into the band.",
    instruction:
      "Pick three details. Clues 1 and 2 MUST share a concrete PHYSICAL or SAME-SCENE link (one is part of the other, they interact, or they're a shown character pairing) — NOT a mere theme. Order weakest -> strongest. CALIBRATION FOR FAIRNESS (target 50-70% solve): clue 1 should be gettable-but-broad (a recognizable element, not a deep cut), and clue 3 must be a genuine CLOSER that lands the film for someone who missed 1-2 — never end on an obscure detail. PHRASING: make every clue VIVID and CONCRETE — a specific image a viewer can picture ('Recording Carrot', 'Standing Stones'), never bland/generic ('Tour Vehicle', 'Coffee Cup').",
  },
  {
    id: "S22",
    name: "paraphrased-lines CALIBRATED",
    hypothesis: "Paraphrase placed 2nd and produced vivid hits; calibrating for fairness should lift it further.",
    instruction:
      "Pick three details, each derived from a MEMORABLE LINE or piece of dialogue, REWORDED into 1-2 vivid plain words (never copy a quote verbatim). Order weakest -> strongest. CALIBRATION FOR FAIRNESS (target 50-70% solve): clue 1 broad/recognizable, clue 3 a true closer (a near-famous line everyone knows) — never end obscure. PHRASING: vivid and concrete, evoking the actual line's image ('Maximum Effort', 'Core Memories'), never bland.",
  },
];

export const byId = (id: string): Strategy | undefined =>
  STRATEGIES.find((s) => s.id === id);
