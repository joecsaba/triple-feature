// Stage 5: the uniqueness test. Tag-and-intersect across the whole deck.
import type { Puzzle } from "./types.js";

export const canonicalTag = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export interface Collision {
  title: string;
  tags: string[];
  collidesWith: string[]; // other film titles whose tag set is a superset of these tags
}

/**
 * A puzzle passes if its three tags, intersected against the tagged-film index,
 * resolve to exactly one film (itself). Any other film whose detail_tags contain
 * ALL three of this puzzle's clue tags is a collision.
 */
export function findCollisions(puzzles: Puzzle[]): Collision[] {
  // Map each film -> set of every tag we know for it (clue tags + detail_tags).
  const tagsByFilm = new Map<string, Set<string>>();
  for (const p of puzzles) {
    const set = new Set<string>();
    for (const t of p.clues) set.add(canonicalTag(t));
    for (const t of p.detail_tags) set.add(canonicalTag(t));
    tagsByFilm.set(p.title, set);
  }

  const collisions: Collision[] = [];
  for (const p of puzzles) {
    const triple = p.clues.map(canonicalTag);
    const collidesWith: string[] = [];
    for (const other of puzzles) {
      if (other.title === p.title) continue;
      const otherTags = tagsByFilm.get(other.title)!;
      if (triple.every((t) => otherTags.has(t))) collidesWith.push(other.title);
    }
    if (collidesWith.length > 0) {
      collisions.push({ title: p.title, tags: triple, collidesWith });
    }
  }
  return collisions;
}
