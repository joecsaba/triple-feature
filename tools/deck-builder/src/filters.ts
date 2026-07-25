// Quality gates for harvested details — Stage 3 enforcement, in CODE (not left to
// the model's judgment). A detail must clear ALL gates to reach triple assembly.
// Each gate maps to a concrete failure mode seen in real clues:
//   giveaway      -> "Shark" for Jaws (ends the game instantly)
//   spoiler       -> ruins a first watch
//   film_specific -> "Amity Island" (proper noun invented for the film = giveaway)
//   jargon        -> "dolly zoom" (iconic but a normal player can't name it)
//   obscure       -> low salience / single-source (unfair)
import type { RankedDetail } from "./types.js";

export interface GateConfig {
  minSalience: number;
  minAccessibility: number;
  minSources: number;
}

/** Defaults target the MAIN deck. Loosen via env for an expert/deep-cut build. */
export const DEFAULT_GATES: GateConfig = {
  minSalience: Number(process.env.MIN_SALIENCE ?? 3),
  minAccessibility: Number(process.env.MIN_ACCESSIBILITY ?? 3),
  minSources: Number(process.env.MIN_SOURCES ?? 2),
};

export type DropReason =
  | "giveaway"
  | "spoiler"
  | "film_specific"
  | "jargon"
  | "obscure";

export interface FilterOutcome {
  usable: RankedDetail[];
  dropped: Record<DropReason, number>;
}

/** Apply the gates; return survivors + a per-reason drop tally for logging. */
export function filterDetails(
  details: RankedDetail[],
  gates: GateConfig = DEFAULT_GATES,
): FilterOutcome {
  const dropped: Record<DropReason, number> = {
    giveaway: 0,
    spoiler: 0,
    film_specific: 0,
    jargon: 0,
    obscure: 0,
  };
  const usable = details.filter((d) => {
    const reason = rejectionReason(d, gates);
    if (reason) {
      dropped[reason]++;
      return false;
    }
    return true;
  });
  return { usable, dropped };
}

/** The first gate a detail fails, or null if it clears them all. Order matters:
 *  most-decisive disqualifiers first so the tally attributes the real reason. */
export function rejectionReason(
  d: RankedDetail,
  gates: GateConfig = DEFAULT_GATES,
): DropReason | null {
  if (d.is_giveaway) return "giveaway";
  if (d.is_spoiler) return "spoiler";
  if (d.is_film_specific) return "film_specific";
  if ((d.accessibility ?? 0) < gates.minAccessibility) return "jargon";
  if ((d.salience ?? 0) < gates.minSalience) return "obscure";
  if ((d.sources?.length ?? 0) < gates.minSources) return "obscure";
  return null;
}
