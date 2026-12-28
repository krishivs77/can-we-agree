import { createRandom, shuffle } from "./random";
import { AGREE_WITHIN, connectedParts, MAX_STEPS, neighbours, spread, validateWorld } from "./simulate";
import { crossesRoad, PEOPLE, SEED, STREET, streetsWorld, type Town } from "./town";
import type { Frame, Link, Opinion, PersonId } from "./types";

/**
 * A separate model, after Friedkin and Johnsen (1990). The first five parts of
 * the page never use it. Each evening, person i takes
 *
 *   s * (their first choice) + (1 - s) * (half their own time + half the average they hear)
 *
 * where s is their stubbornness, from 0 to 1. With every s at 0 this is exactly
 * the rule in simulate.ts.
 */
export interface StubbornWorld {
  /** Everyone's first choice. Stubborn people keep returning to it. */
  readonly start: Frame;
  readonly links: readonly Link[];
  readonly stubbornness: readonly number[];
}

export type StubbornOutcome =
  /** Everyone is within five minutes, and will be where they are heading. */
  | "agreed"
  /** Everyone has all but reached where they are heading, and it is not one time. */
  | "settled"
  /** The evening limit came before either could be shown. */
  | "limit";

export interface StubbornRun {
  readonly frames: readonly Frame[];
  readonly outcome: StubbornOutcome;
  /** Where each person is heading, solved directly rather than read off the last evening. */
  readonly limits: Frame;
}

/** Half a minute of the 300. */
export const SETTLED_NEAR = 1 / 600;

export function stubbornStep(
  current: Frame,
  start: Frame,
  listensTo: readonly (readonly PersonId[])[],
  stubbornness: readonly number[],
): Frame {
  return current.map((own, id) => {
    const heard = listensTo[id] ?? [];
    // Someone with no friends hears only themselves, so they never move.
    if (heard.length === 0) return own;
    let sum = 0;
    for (const other of heard) sum += current[other] as number;
    const s = stubbornness[id] as number;
    return s * (start[id] as number) + (1 - s) * (own / 2 + sum / heard.length / 2);
  });
}

/** Solves a small set of linear equations by elimination, swapping rows to keep it accurate. */
function solve(rows: number[][]): number[] {
  const n = rows.length;
  for (let k = 0; k < n; k++) {
    let best = k;
    for (let r = k + 1; r < n; r++) {
      if (Math.abs(rows[r]?.[k] as number) > Math.abs(rows[best]?.[k] as number)) best = r;
    }
    [rows[k], rows[best]] = [rows[best] as number[], rows[k] as number[]];
    const pivot = rows[k] as number[];
    for (let r = k + 1; r < n; r++) {
      const row = rows[r] as number[];
      const times = (row[k] as number) / (pivot[k] as number);
      if (times !== 0)
        for (let c = k; c <= n; c++) row[c] = (row[c] as number) - times * (pivot[c] as number);
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let k = n - 1; k >= 0; k--) {
    const row = rows[k] as number[];
    let rest = row[n] as number;
    for (let c = k + 1; c < n; c++) rest -= (row[c] as number) * (x[c] as number);
    x[k] = rest / (row[k] as number);
  }
  return x;
}

/**
 * Where everyone is heading: the one set of times that an evening leaves unchanged.
 *
 * In a connected group with any stubbornness at all it is unique, and found by
 * solving x = s * first + (1 - s) * (x / 2 + average heard / 2). With none, the
 * group agrees on the average that counts people by how many friends they have.
 */
export function headingFor({ start, links, stubbornness }: StubbornWorld): Frame {
  const listensTo = neighbours(start.length, links);
  const limits = [...start];
  for (const part of connectedParts(listensTo)) {
    if (part.length === 1) continue;
    if (part.every((id) => stubbornness[id] === 0)) {
      let total = 0;
      let weight = 0;
      for (const id of part) {
        const friends = listensTo[id]?.length ?? 0;
        total += friends * (start[id] as number);
        weight += friends;
      }
      for (const id of part) limits[id] = total / weight;
      continue;
    }
    const place = new Map(part.map((id, k) => [id, k]));
    const rows = part.map((id, k) => {
      const s = stubbornness[id] as number;
      const heard = listensTo[id] ?? [];
      const row = new Array<number>(part.length + 1).fill(0);
      row[k] = 1 - (1 - s) / 2;
      for (const other of heard) {
        const c = place.get(other) as number;
        row[c] = (row[c] as number) - (1 - s) / 2 / heard.length;
      }
      row[part.length] = s * (start[id] as number);
      return row;
    });
    solve(rows).forEach((x, k) => {
      limits[part[k] as number] = x;
    });
  }
  return limits;
}

/** The furthest anyone still is from where they are heading. It never grows from one evening to the next. */
export function distance(frame: Frame, limits: Frame): number {
  return Math.max(...frame.map((x, id) => Math.abs(x - (limits[id] as number))));
}

/**
 * Runs until everyone agrees, or has settled without agreeing, or the limit comes.
 * Which of the first two can happen is decided by where they are heading, never by
 * how slowly they are moving. A crowd that is only passing through agreement plays on.
 */
export function simulateStubborn(world: StubbornWorld, maxSteps = MAX_STEPS): StubbornRun {
  const { start, links, stubbornness } = world;
  const problems = validateWorld({ start, links, immovable: [] });
  if (stubbornness.length !== start.length) problems.push("stubbornness missing for somebody");
  if (stubbornness.some((s) => !(s >= 0 && s <= 1))) problems.push("stubbornness outside 0 to 1");
  if (problems.length > 0) throw new Error(`Invalid world: ${problems.join(", ")}`);

  const listensTo = neighbours(start.length, links);
  const limits = headingFor(world);
  const willAgree = spread(limits) <= AGREE_WITHIN;
  const frames: Frame[] = [start];
  let now = start;
  for (;;) {
    if (willAgree ? spread(now) <= AGREE_WITHIN : distance(now, limits) <= SETTLED_NEAR) {
      return { frames, outcome: willAgree ? "agreed" : "settled", limits };
    }
    if (frames.length > maxSteps) return { frames, outcome: "limit", limits };
    now = stubbornStep(now, start, listensTo, stubbornness);
    frames.push(now);
  }
}

/**
 * How stubborn each person is compared with the most stubborn, from 0 to 1 in 40
 * equal steps. Drawn from its own seed, so the town itself is unchanged, and fixed,
 * so moving the slider changes how stubborn people are but never who is stubborn.
 */
export const RELATIVE_STUBBORNNESS: readonly number[] = shuffle(
  Array.from({ length: PEOPLE }, (_, k) => k / (PEOPLE - 1)),
  createRandom(SEED + 1000),
);

/** `most` is the slider: the stubbornness of the most stubborn person, 0 to 1. */
export const stubbornnessFor = (most: number): number[] => RELATIVE_STUBBORNNESS.map((share) => share * most);

/** The two streets with everyone back at their first choice, plus any friendships across the road. */
export function stubbornWorld(
  town: Town,
  visitor: Opinion,
  added: readonly Link[],
  most: number,
): StubbornWorld {
  if (!added.every(crossesRoad)) throw new Error("A friendship joins one person from each street");
  const { start, links } = streetsWorld(town, visitor);
  return { start, links: [...links, ...added], stubbornness: stubbornnessFor(most) };
}

/** Evenings from the start to the last frame. */
export const eveningsIn = (run: { readonly frames: readonly Frame[] }): number => run.frames.length - 1;

/** Whether each street, taken alone, is heading for one time. */
export function streetsAgree(limits: Frame): boolean {
  return spread(limits.slice(0, STREET)) <= AGREE_WITHIN && spread(limits.slice(STREET)) <= AGREE_WITHIN;
}
