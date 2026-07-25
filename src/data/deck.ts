// The bundled seed deck, validated at import. In the RN app, movies.json ships as
// a bundled asset and is imported the same way (Metro resolves JSON imports).
// If the file is ever hand-edited into an invalid state, this throws at startup —
// which is what we want: fail loud, not mid-game.
// JSON import attribute — required by Node's NodeNext resolver, and supported by
// Vite 5. (Earlier we tried the bare import, but NodeNext typecheck rejects that.)
import raw from "../../movies.json" with { type: "json" };
import { loadDeck } from "./seed.js";
import type { Puzzle } from "../game/types.js";

export const SEED_DECK: Puzzle[] = loadDeck(raw);
