import { describe, expect, it } from "vitest";
import { createRandom } from "./random";
import { AGREE_WITHIN, evenings, neighbours, simulate, spread, step, validateWorld } from "./simulate";
import { buildTown, crowdWorld, joinedWorld, OLIVE, oliveWorld, streetsWorld } from "./town";
import type { Frame, Link, World } from "./types";

const town = buildTown();
const NINE = 0.8;
const TIMES = Array.from({ length: 11 }, (_, k) => k / 10);
const clock = (x: number) => {
  const minutes = Math.round(300 * x);
  return `${5 + Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
};
const world = (start: Frame, links: Link[], immovable: number[] = []): World => ({ start, links, immovable });
const settleFor = (w: World, steps: number) => {
  const lists = neighbours(w.start.length, w.links);
  let now = w.start;
  for (let i = 0; i < steps; i++) now = step(now, lists, new Set(w.immovable));
  return now;
};
const near = (frame: Frame, expected: number[]) =>
  frame.forEach((x, i) => {
    expect(x).toBeCloseTo(expected[i] as number, 9);
  });

describe("small cases worked out by hand", () => {
  it("two friends meet in the middle after one evening", () => {
    near(settleFor(world([0, 1], [[0, 1]]), 1), [0.5, 0.5]);
  });

  it("the middle of three counts double", () => {
    const row = world(
      [0, 0, 1],
      [
        [0, 1],
        [1, 2],
      ],
    );
    near(settleFor(row, 1), [0, 0.25, 0.5]);
    near(settleFor(row, 200), [0.25, 0.25, 0.25]);
    expect(simulate(row).limits).toEqual([0.25, 0.25, 0.25]);
  });

  it("separate pairs settle separately", () => {
    const pairs = world(
      [0, 0.2, 0.6, 1],
      [
        [0, 1],
        [2, 3],
      ],
    );
    near(settleFor(pairs, 50), [0.1, 0.1, 0.8, 0.8]);
    expect(simulate(pairs).outcome).toBe("separate");
  });

  it("one immovable person decides", () => {
    const row = world(
      [0.9, 0.2, 0.1],
      [
        [0, 1],
        [1, 2],
      ],
      [0],
    );
    near(settleFor(row, 400), [0.9, 0.9, 0.9]);
    expect(simulate(row)).toMatchObject({ outcome: "agreed", limits: [0.9, 0.9, 0.9] });
  });

  it("two rivals who never move keep the others between them", () => {
    const row = world(
      [0, 0.5, 0.5, 1],
      [
        [0, 1],
        [1, 2],
        [2, 3],
      ],
      [0, 3],
    );
    near(settleFor(row, 400), [0, 1 / 3, 2 / 3, 1]);
    expect(simulate(row).outcome).toBe("never");
  });

  it("an immovable person hears nobody, even in the middle of a row", () => {
    const row = world(
      [0.7, 0, 0.7, 1],
      [
        [0, 1],
        [1, 2],
        [2, 3],
      ],
      [1, 3],
    );
    near(settleFor(row, 400), [0, 0, 0.5, 1]);
  });

  it("people who already agree stop at once and do not move", () => {
    const run = simulate(
      world(
        [0.37, 0.37, 0.37],
        [
          [0, 1],
          [1, 2],
        ],
      ),
    );
    expect(evenings(run)).toBe(0);
    expect(run.outcome).toBe("agreed");
  });

  it("a person with no friends keeps their time", () => {
    expect(settleFor(world([0.3], []), 5)).toEqual([0.3]);
  });
});

describe("the seeded town", () => {
  it("draws the documented random numbers", () => {
    const random = createRandom(20270101);
    expect([random(), random(), random()]).toEqual([
      0.5269882124848664, 0.31607888685539365, 0.6743341812398285,
    ]);
  });

  it("is the same every time", () => {
    expect(buildTown()).toEqual(town);
    expect(simulate(crowdWorld(town, NINE))).toEqual(simulate(crowdWorld(town, NINE)));
  });

  it("has 100 friendships in each network, and five for Olive", () => {
    expect(town.groupLinks).toHaveLength(100);
    expect(town.streetLinks).toHaveLength(100);
    expect(neighbours(40, town.groupLinks)[OLIVE]).toHaveLength(5);
  });
});

describe("documented results for a visitor who says 9:00", () => {
  it("everyone talks: 19 evenings, 7:30", () => {
    const run = simulate(crowdWorld(town, NINE));
    expect([evenings(run), run.outcome, clock(run.limits[0] as number)]).toEqual([19, "agreed", "7:30"]);
  });

  it("two streets: 6:12 and 8:52", () => {
    const run = simulate(streetsWorld(town, NINE));
    expect(run.outcome).toBe("separate");
    expect([run.limits[0], run.limits[20]].map((x) => clock(x as number))).toEqual(["6:12", "8:52"]);
  });

  it("one example friendship: 513 evenings, 7:32", () => {
    const run = simulate(joinedWorld(town, NINE, [[10, 25]]));
    expect([evenings(run), run.outcome, clock(run.limits[0] as number)]).toEqual([513, "agreed", "7:32"]);
  });

  it("Olive: 335 evenings, 5:00", () => {
    const run = simulate(oliveWorld(town, NINE));
    expect([evenings(run), run.outcome, run.limits[0]]).toEqual([335, "agreed", 0]);
  });

  it("the quickest five friendships found in development: 88 evenings, in any order", () => {
    const five: Link[] = [
      [3, 36],
      [6, 25],
      [11, 39],
      [12, 34],
      [17, 38],
    ];
    expect(evenings(simulate(joinedWorld(town, NINE, five)))).toBe(88);
    expect(evenings(simulate(joinedWorld(town, NINE, five.toReversed())))).toBe(88);
  });

  it("a fifth friendship can add an evening", () => {
    const four: Link[] = [
      [5, 25],
      [1, 21],
      [17, 21],
      [5, 33],
    ];
    expect(evenings(simulate(joinedWorld(town, NINE, four)))).toBe(194);
    expect(evenings(simulate(joinedWorld(town, NINE, [...four, [5, 21]])))).toBe(195);
  });
});

describe("every starting time", () => {
  it("matches the specification table", () => {
    const row = (visitor: number) => {
      const crowd = simulate(crowdWorld(town, visitor));
      const streets = simulate(streetsWorld(town, visitor));
      return [
        evenings(crowd),
        clock(crowd.limits[0] as number),
        clock(streets.limits[0] as number),
        clock(streets.limits[20] as number),
        evenings(simulate(oliveWorld(town, visitor))),
      ].join(" ");
    };
    expect(TIMES.map(row)).toEqual([
      "17 7:23 6:07 8:53 331",
      "18 7:24 6:08 8:53 331",
      "18 7:25 6:09 8:53 332",
      "18 7:26 6:10 8:53 332",
      "18 7:27 6:11 8:53 333",
      "18 7:28 6:13 8:53 333",
      "18 7:29 6:12 8:50 334",
      "19 7:29 6:12 8:51 334",
      "19 7:30 6:12 8:52 335",
      "19 7:31 6:12 8:53 335",
      "19 7:32 6:12 8:54 336",
    ]);
  });

  it.each(TIMES)(
    "all 400 single friendships bring the town together (visitor %d)",
    (visitor) => {
      const counts: number[] = [];
      for (let a = 0; a < 20; a++) {
        for (let b = 20; b < 40; b++) {
          const run = simulate(joinedWorld(town, visitor, [[a, b]]));
          expect(run.outcome).toBe("agreed");
          counts.push(evenings(run));
        }
      }
      counts.sort((x, y) => x - y);
      expect(counts[0]).toBeGreaterThanOrEqual(445);
      expect(counts[399]).toBeLessThanOrEqual(763);
      if (visitor === NINE) expect([counts[0], counts[399]]).toEqual([447, 755]);
    },
    20000,
  );
});

describe("properties of every run", () => {
  const runs = [crowdWorld, streetsWorld, oliveWorld].map((make) => simulate(make(town, NINE)));
  runs.push(simulate(joinedWorld(town, NINE, [[10, 25]])));

  it("never goes earlier than the earliest or later than the latest", () => {
    for (const { frames } of runs) {
      for (let i = 1; i < frames.length; i++) {
        const [now, before] = [frames[i] as Frame, frames[i - 1] as Frame];
        expect(Math.min(...now)).toBeGreaterThanOrEqual(Math.min(...before) - 1e-12);
        expect(Math.max(...now)).toBeLessThanOrEqual(Math.max(...before) + 1e-12);
      }
    }
  });

  it("stops on the first evening within five minutes, before the limit is reached exactly", () => {
    const { frames, limits } = runs[3] as (typeof runs)[number];
    expect(spread(frames.at(-1) as Frame)).toBeLessThanOrEqual(AGREE_WITHIN);
    expect(spread(frames.at(-2) as Frame)).toBeGreaterThan(AGREE_WITHIN);
    expect(spread(frames.at(-1) as Frame)).toBeGreaterThan(0);
    expect(Math.abs((frames.at(-1)?.[0] as number) - (limits[0] as number))).toBeLessThan(AGREE_WITHIN);
  });

  it("keeps the friend-weighted average fixed when nobody is immovable", () => {
    const w = joinedWorld(town, NINE, [[10, 25]]);
    const friends = neighbours(40, w.links).map((list) => list.length);
    const total = (f: Frame) => f.reduce((sum, x, i) => sum + x * (friends[i] as number), 0);
    expect(total(settleFor(w, 300))).toBeCloseTo(total(w.start), 10);
  });

  it("does not depend on how people are numbered", () => {
    const w = crowdWorld(town, NINE);
    const flip = (id: number) => 39 - id;
    const links = w.links.map(([a, b]): Link => [flip(b), flip(a)]);
    const flipped = simulate(world(w.start.toReversed(), links));
    expect(evenings(flipped)).toBe(19);
    near((flipped.frames.at(-1) as Frame).toReversed(), [
      ...((runs[0] as (typeof runs)[number]).frames.at(-1) as Frame),
    ]);
  });

  it("reports slow movement as still moving, never as a split", () => {
    const run = simulate(joinedWorld(town, NINE, [[10, 25]]), 30);
    expect(run.outcome).toBe("stillMoving");
    expect(evenings(run)).toBe(30);
  });
});

describe("invalid input", () => {
  it.each([
    ["opinion above 1", world([1.2, 0], [[0, 1]])],
    ["opinion not a number", world([Number.NaN, 0], [[0, 1]])],
    ["unknown person", world([0, 1], [[0, 5]])],
    ["self-link", world([0, 1], [[1, 1]])],
    [
      "duplicate",
      world(
        [0, 1],
        [
          [0, 1],
          [0, 1],
        ],
      ),
    ],
    ["unknown immovable", world([0, 1], [[0, 1]], [7])],
    ["nobody", world([], [])],
  ])("is refused: %s", (_, bad) => {
    expect(validateWorld(bad)).not.toEqual([]);
    expect(() => simulate(bad)).toThrow();
  });

  it("refuses friendships that do not cross the road, and duplicates", () => {
    expect(() => joinedWorld(town, NINE, [[1, 2]])).toThrow();
    expect(() => joinedWorld(town, NINE, [[25, 10]])).toThrow();
    expect(() =>
      simulate(
        joinedWorld(town, NINE, [
          [10, 25],
          [10, 25],
        ]),
      ),
    ).toThrow();
  });
});
