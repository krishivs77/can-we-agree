import { STREET } from "./engine/town";
import type { Link, PersonId } from "./engine/types";

export const MOST_FRIENDSHIPS = 5;

/**
 * The quickest five friendships found by searching while this was being made.
 * It is not proved to be the best, so the page only ever says "we've found".
 */
export const QUICKEST_FOUND: readonly Link[] = [
  [3, 36],
  [6, 25],
  [11, 39],
  [12, 34],
  [17, 38],
];

export type Problem = "missing" | "duplicate" | "full";

/** Why this friendship cannot be added, or null if it can. */
export function addProblem(
  links: readonly Link[],
  early: PersonId | null,
  late: PersonId | null,
): Problem | null {
  if (links.length >= MOST_FRIENDSHIPS) return "full";
  if (early === null || late === null) return "missing";
  return links.some(([a, b]) => a === early && b === late) ? "duplicate" : null;
}

/** 0, 1 or 2, matching "Fewer than 100", "100 to 199" and "200 or more". */
export const guessFor = (evenings: number) => (evenings < 100 ? 0 : evenings < 200 ? 1 : 2);

/** True when several friendships all depend on one person. */
export function allOnOne(links: readonly Link[]): boolean {
  if (links.length < 2) return false;
  return [0, 1].some((side) => links.every((link) => link[side] === links[0]?.[side]));
}

export interface Attempt {
  readonly links: readonly Link[];
  readonly evenings: number;
  /** How many tries so far, this one included. */
  readonly tries: number;
  /** The best so far, this one included. */
  readonly best: number;
  /** What their one friendship took in part 3. */
  readonly single: number;
  /** What the quickest five found take, for this visitor's time. */
  readonly quickest: number;
  readonly dinner: string;
}

/** One line under the numbers. The first that applies wins. */
export function noteFor({ links, evenings, tries, best, single, quickest, dinner }: Attempt): string {
  if (evenings > single) {
    return `That’s ${evenings - single} more than your one friendship. Who you connect matters too.`;
  }
  if (allOnOne(links)) {
    const count = links.length === MOST_FRIENDSHIPS ? "all five" : `all ${NUMBER_WORDS[links.length]}`;
    return `You used ${count} friendships on one person. Try spreading them out.`;
  }
  if (best < quickest) return "That beats the quickest we’d found.";
  if (best === quickest) return "That matches the quickest we’ve found.";
  if (tries === 2) return "Try ten different people who already know a lot of neighbours.";
  if (tries > 2) return `The quickest five we’ve found take ${quickest} evenings.`;
  if (evenings === single) return "That’s the same as your one friendship.";
  return `That’s ${single - evenings} fewer than one friendship. Dinner is still ${dinner}: only the wait changed.`;
}

export const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five"] as const;

export const isEarly = (id: PersonId) => id < STREET;
