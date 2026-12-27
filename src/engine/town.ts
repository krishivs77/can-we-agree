import { createRandom, shuffle } from "./random";
import { simulate } from "./simulate";
import type { Frame, Link, Opinion, PersonId, World } from "./types";

/** Every random choice comes from this seed. Changing it changes every number on the page. */
export const SEED = 4;
export const PEOPLE = 40;
export const STREET = 20;
export const OLIVE: PersonId = 1;

export interface Town {
  readonly groupLinks: readonly Link[];
  readonly streetLinks: readonly Link[];
  readonly groupStart: Frame;
  readonly earlyStart: Frame;
  readonly lateStart: Frame;
  readonly oliveStart: Frame;
}

/** A ring, so nobody is cut off, plus random friendships up to `total`. */
function ringPlus(count: number, total: number, random: () => number, base = 0): Link[] {
  const links = new Map<string, Link>();
  const add = (a: number, b: number) => {
    const link: Link = [base + Math.min(a, b), base + Math.max(a, b)];
    links.set(link.join("-"), link);
  };
  for (let i = 0; i < count; i++) add(i, (i + 1) % count);
  while (links.size < total) {
    const a = Math.floor(random() * count);
    const b = Math.floor(random() * count);
    if (a !== b) add(a, b);
  }
  return [...links.values()];
}

const evenly = (count: number, from: number, to: number) =>
  Array.from({ length: count }, (_, k) => from + ((to - from) * k) / (count - 1));

/** Draws everything random, in this fixed order. */
export function buildTown(seed = SEED): Town {
  const random = createRandom(seed);
  const groupLinks = ringPlus(PEOPLE, 100, random);
  const streetLinks = [...ringPlus(STREET, 50, random), ...ringPlus(STREET, 50, random, STREET)];
  return {
    groupLinks,
    streetLinks,
    groupStart: shuffle(evenly(PEOPLE, 0, 1), random),
    earlyStart: shuffle(evenly(STREET, 0, 0.45), random),
    lateStart: shuffle(evenly(STREET, 0.55, 1), random),
    oliveStart: shuffle(evenly(PEOPLE, 0, 1), random),
  };
}

const replace = (frame: Frame, id: PersonId, value: Opinion): Frame =>
  frame.map((x, i) => (i === id ? value : x));

/** Seat 0 is on Early Street and seat 20 on Late Street. Exactly 7:30 goes Early. */
export function visitorSeat(visitor: Opinion): PersonId {
  return visitor <= 0.5 ? 0 : STREET;
}

/** Act 1: one connected crowd. */
export function crowdWorld(town: Town, visitor: Opinion): World {
  return { start: replace(town.groupStart, 0, visitor), links: town.groupLinks, immovable: [] };
}

/** Act 2: two streets with no contact. */
export function streetsWorld(town: Town, visitor: Opinion): World {
  const start = replace([...town.earlyStart, ...town.lateStart], visitorSeat(visitor), visitor);
  return { start, links: town.streetLinks, immovable: [] };
}

/** True when a friendship joins one known person from each street. */
export function crossesRoad([a, b]: Link): boolean {
  return Number.isInteger(a) && Number.isInteger(b) && a >= 0 && a < STREET && b >= STREET && b < PEOPLE;
}

/**
 * Act 3: the streets, each exactly at its own settled time, plus friendships
 * across the road.
 */
export function joinedWorld(town: Town, visitor: Opinion, added: readonly Link[]): World {
  if (!added.every(crossesRoad)) throw new Error("A friendship joins one person from each street");
  const settled = simulate(streetsWorld(town, visitor)).limits.map((x) => x as number);
  return { start: settled, links: [...town.streetLinks, ...added], immovable: [] };
}

/** Act 4: a connected crowd in which Olive wants five and never listens. */
export function oliveWorld(town: Town, visitor: Opinion): World {
  const start = replace(replace(town.oliveStart, OLIVE, 0), 0, visitor);
  return { start, links: town.groupLinks, immovable: [OLIVE] };
}
