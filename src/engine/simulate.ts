import type { Frame, Link, Opinion, Outcome, PersonId, Run, World } from "./types";

/** Agreement: the earliest and latest are within 5 of the 300 minutes. */
export const AGREE_WITHIN = 1 / 60;
/** Nobody moves more than this in one evening. Used only for the "never" case. */
export const SETTLED_WITHIN = 1e-6;
export const MAX_STEPS = 2000;

export function neighbours(count: number, links: readonly Link[]): PersonId[][] {
  const lists: PersonId[][] = Array.from({ length: count }, () => []);
  for (const [a, b] of links) {
    lists[a]?.push(b);
    lists[b]?.push(a);
  }
  return lists;
}

/** Problems with a world. An empty list means it is valid. */
export function validateWorld({ start, links, immovable }: World): string[] {
  const problems: string[] = [];
  const known = (id: number) => Number.isInteger(id) && id >= 0 && id < start.length;
  if (start.length === 0) problems.push("nobody lives here");
  if (start.some((x) => !(x >= 0 && x <= 1))) problems.push("opinion outside 0 to 1");
  const seen = new Set<string>();
  for (const [a, b] of links) {
    if (!known(a) || !known(b)) problems.push("link to an unknown person");
    if (a >= b) problems.push("link is not smaller id first");
    if (seen.has(`${a}-${b}`)) problems.push("duplicate link");
    seen.add(`${a}-${b}`);
  }
  if (immovable.some((id) => !known(id))) problems.push("unknown immovable person");
  return problems;
}

/**
 * One evening. Everyone reads the same previous frame, keeps half of their own
 * time and takes half from the plain average of the people they listen to.
 */
export function step(
  current: Frame,
  listensTo: readonly (readonly PersonId[])[],
  immovable: ReadonlySet<PersonId>,
): Frame {
  return current.map((own, id) => {
    const heard = listensTo[id] ?? [];
    if (heard.length === 0 || immovable.has(id)) return own;
    let sum = 0;
    for (const other of heard) sum += current[other] as number;
    return own / 2 + sum / heard.length / 2;
  });
}

export function spread(frame: Frame): number {
  return Math.max(...frame) - Math.min(...frame);
}

/** Groups of people who can reach each other through friendships. */
export function connectedParts(listensTo: readonly (readonly PersonId[])[]): PersonId[][] {
  const seen = new Set<PersonId>();
  const parts: PersonId[][] = [];
  for (let first = 0; first < listensTo.length; first++) {
    if (seen.has(first)) continue;
    const part = [first];
    seen.add(first);
    for (const id of part) {
      for (const other of listensTo[id] ?? []) {
        if (!seen.has(other)) {
          seen.add(other);
          part.push(other);
        }
      }
    }
    parts.push(part);
  }
  return parts;
}

/**
 * The exact value a connected part approaches. One immovable person decides it.
 * With none, people count in proportion to how many friends they have. With
 * rivals who never move there is no shared value.
 */
function limitOf(
  part: readonly PersonId[],
  start: Frame,
  listensTo: readonly (readonly PersonId[])[],
  immovable: ReadonlySet<PersonId>,
): Opinion | null {
  const fixed = part.filter((id) => immovable.has(id)).map((id) => start[id] as number);
  if (fixed.length > 0) return fixed.every((x) => x === fixed[0]) ? (fixed[0] as number) : null;
  if (part.length === 1) return start[part[0] as number] as number;
  let total = 0;
  let weight = 0;
  for (const id of part) {
    const friends = listensTo[id]?.length ?? 0;
    total += friends * (start[id] as number);
    weight += friends;
  }
  return total / weight;
}

/**
 * Runs a world to its stopping evening. What will eventually happen is decided
 * by who can reach whom, never by how fast people are moving.
 */
export function simulate(world: World, maxSteps = MAX_STEPS): Run {
  const problems = validateWorld(world);
  if (problems.length > 0) throw new Error(`Invalid world: ${problems.join(", ")}`);

  const { start } = world;
  const listensTo = neighbours(start.length, world.links);
  const immovable = new Set(world.immovable);
  const parts = connectedParts(listensTo);
  const partLimits = parts.map((part) => limitOf(part, start, listensTo, immovable));

  const limits: (Opinion | null)[] = start.map(() => null);
  parts.forEach((part, k) => {
    for (const id of part) limits[id] = partLimits[k] ?? null;
  });

  const rivals = partLimits.includes(null);
  const goal: Outcome = rivals ? "never" : parts.length > 1 ? "separate" : "agreed";
  const finished = (now: Frame, before: Frame | undefined) =>
    rivals
      ? before !== undefined && now.every((x, id) => Math.abs(x - (before[id] as number)) <= SETTLED_WITHIN)
      : parts.every((part) => spread(part.map((id) => now[id] as number)) <= AGREE_WITHIN);

  const frames: Frame[] = [start];
  let now = start;
  let before: Frame | undefined;
  while (!finished(now, before)) {
    if (frames.length > maxSteps) return { frames, outcome: "stillMoving", limits };
    before = now;
    now = step(now, listensTo, immovable);
    frames.push(now);
  }
  return { frames, outcome: goal, limits };
}

/** Evenings from the start to the last frame. */
export function evenings(run: Run): number {
  return run.frames.length - 1;
}
