import { PEOPLE, STREET } from "./engine/town";
import type { Opinion, PersonId } from "./engine/types";

/** Which column each person stands in. Columns never change during an act. */
export function columnOf(id: PersonId, streets: boolean): number {
  if (id >= STREET) return STREET + ((7 * (id - STREET) + 11) % STREET);
  if (streets) return (7 * id + 10) % STREET;
  const column = (7 * id + 11) % STREET;
  // Swapped so that the tags "you" and "Olive" have room side by side.
  return column === 18 ? 19 : column === 19 ? 18 : column;
}

/** "Early 1" is the leftmost person on Early Street. */
export function nameOf(id: PersonId): string {
  const column = columnOf(id, true);
  return id < STREET ? `Early ${column + 1}` : `Late ${column - STREET + 1}`;
}

/** People on one street, from left to right. */
export function streetInOrder(first: PersonId): PersonId[] {
  return Array.from({ length: STREET }, (_, k) => first + k).sort(
    (a, b) => columnOf(a, true) - columnOf(b, true),
  );
}

export interface Geometry {
  readonly width: number;
  readonly height: number;
  /** 1 on the smallest phone, 1.5 on a desktop. */
  readonly scale: number;
  readonly radius: number;
  readonly pitch: number;
  readonly left: number;
  readonly road: number;
  readonly pad: number;
}

/** `dense` is the opening picture, where each half hour is exactly one button tall. */
export function geometryFor(width: number, height: number, dense = false): Geometry {
  const wide = width >= 600;
  const scale = wide ? 1.5 : width >= 360 ? 1.1 : 1;
  const [left, right, road] = wide ? [84, 18, 26] : [47, 6, 14];
  const pitch = (width - left - right - road) / PEOPLE;
  const radius = Math.min(9.4, pitch * 0.84);
  // Enough room above 5:00 for a whole table with people seated behind it.
  const seatedHalf = 10 * scale + 2 * radius + 5;
  return {
    width,
    height,
    scale,
    radius,
    pitch,
    left,
    road,
    pad: dense ? height / 22 : Math.max(wide ? 44 : 24, seatedHalf),
  };
}

export function yOf(g: Geometry, time: Opinion): number {
  return g.pad + time * (g.height - 2 * g.pad);
}

export function xOf(g: Geometry, id: PersonId, streets: boolean): number {
  const column = columnOf(id, streets);
  return g.left + g.pitch * (column + 0.5) + (column >= STREET ? g.road : 0);
}

export function roadX(g: Geometry): number {
  return g.left + STREET * g.pitch + g.road / 2;
}

export function boardHeight(g: Geometry): number {
  return 20 * g.scale;
}

/** Even columns sit above the table and odd columns below it. */
export function seatOffset(g: Geometry, id: PersonId, streets: boolean): number {
  const side = columnOf(id, streets) % 2 === 0 ? -1 : 1;
  return side * (boardHeight(g) / 2 + g.radius + 1.8);
}

/** Left and right edges of a table that seats these people. */
export function tableSpan(g: Geometry, ids: readonly PersonId[], streets: boolean): [number, number] {
  const xs = ids.map((id) => xOf(g, id, streets));
  return [Math.min(...xs) - g.pitch / 2 - 3, Math.max(...xs) + g.pitch / 2 + 3];
}

/** The seated person nearest a tap, on whichever side of the road was tapped. */
export function nearestSeated(
  g: Geometry,
  x: number,
  y: number,
  times: readonly [early: Opinion, late: Opinion],
): PersonId {
  const late = x > roadX(g);
  const table = yOf(g, late ? times[1] : times[0]);
  let best = late ? STREET : 0;
  let shortest = Number.POSITIVE_INFINITY;
  for (let id = late ? STREET : 0; id < (late ? PEOPLE : STREET); id++) {
    const distance = Math.hypot(xOf(g, id, true) - x, table + seatOffset(g, id, true) - y);
    if (distance < shortest) [best, shortest] = [id, distance];
  }
  return best;
}

/** Where a tag beside a scattered person hides the fewest others: below, above, right or left. */
export function freeSpot(
  g: Geometry,
  id: PersonId,
  times: readonly Opinion[],
  streets: boolean,
  halfWidth: number,
): [dx: number, dy: number] {
  const x = xOf(g, id, streets);
  const y = yOf(g, times[id] as number);
  const down = g.radius + 14 * g.scale;
  const across = g.radius + halfWidth + 5;
  let best: [number, number] = [0, down];
  let fewest = Number.POSITIVE_INFINITY;
  for (const [dx, dy] of [
    [0, down],
    [0, -down],
    [across, 0],
    [-across, 0],
  ] as const) {
    let hidden = 0;
    for (let other = 0; other < times.length; other++) {
      if (other === id) continue;
      const nearX = Math.abs(xOf(g, other, streets) - x - dx) < halfWidth + g.radius;
      const nearY = Math.abs(yOf(g, times[other] as number) - y - dy) < 10 * g.scale + g.radius;
      if (nearX && nearY) hidden++;
    }
    const outside =
      x + dx - halfWidth < g.left || x + dx + halfWidth > g.width || y + dy < 12 || y + dy > g.height - 12;
    if (outside) hidden += 9;
    if (hidden < fewest) [best, fewest] = [[dx, dy], hidden];
  }
  return best;
}
