import { describe, expect, it } from "vitest";
import { type Attempt, addProblem, allOnOne, guessFor, noteFor, QUICKEST_FOUND } from "./challenge";
import { percent } from "./copy";
import { AGREE_WITHIN, neighbours, simulate, spread } from "./engine/simulate";
import {
  distance,
  eveningsIn,
  headingFor,
  RELATIVE_STUBBORNNESS,
  SETTLED_NEAR,
  type StubbornWorld,
  simulateStubborn,
  stubbornnessFor,
  stubbornStep,
  stubbornWorld,
} from "./engine/stubborn";
import { buildTown, crowdWorld, joinedWorld, oliveWorld, PEOPLE, streetsWorld } from "./engine/town";
import type { Frame, Link } from "./engine/types";
import { type Action, initialState, reducer, type State } from "./flow";

const town = buildTown();
const TIMES = Array.from({ length: 11 }, (_, k) => k / 10);
const world = (start: number[], links: Link[], stubbornness: number[]): StubbornWorld => ({
  start,
  links,
  stubbornness,
});
const near = (actual: Frame, expected: number[]) => {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((x, i) => {
    expect(x).toBeCloseTo(expected[i] as number, 12);
  });
};
const step = (w: StubbornWorld) =>
  stubbornStep(w.start, w.start, neighbours(w.start.length, w.links), w.stubbornness);
const pair: Link[] = [[0, 1]];
const row: Link[] = [
  [0, 1],
  [1, 2],
];
const FRIENDSHIPS: Link[][] = [[], [[10, 25]], [...QUICKEST_FOUND]];

describe("small towns worked out by hand", () => {
  it("two half-stubborn friends stop a quarter of the way in, after one evening", () => {
    const w = world([0, 1], pair, [0.5, 0.5]);
    near(step(w), [0.25, 0.75]);
    near(headingFor(w), [0.25, 0.75]);
    const run = simulateStubborn(w);
    expect([run.outcome, eveningsIn(run)]).toEqual(["settled", 1]);
  });

  it("a fully stubborn person never moves, and a flexible friend comes to them", () => {
    const w = world([0, 1], pair, [1, 0]);
    near(step(w), [0, 0.5]);
    near(headingFor(w), [0, 0]);
    const run = simulateStubborn(w);
    expect(run.outcome).toBe("agreed");
    expect(run.frames.every((frame) => frame[0] === 0)).toBe(true);
  });

  it("two fully stubborn friends are settled before they start", () => {
    const run = simulateStubborn(world([0, 1], pair, [1, 1]));
    expect([run.outcome, eveningsIn(run)]).toEqual(["settled", 0]);
  });

  it("one partly stubborn person among flexible ones still decides", () => {
    near(headingFor(world([0, 0, 1], row, [0, 0, 0.5])), [1, 1, 1]);
  });

  it("three connected people can end at three different times", () => {
    const w = world([0, 0, 1], row, [0.5, 0, 0.5]);
    near(step(w), [0, 0.25, 0.75]);
    near(headingFor(w), [1 / 6, 1 / 2, 5 / 6]);
    expect(simulateStubborn(w).outcome).toBe("settled");
  });

  it("one evening is not the end when stubbornness differs", () => {
    const w = world([0, 0, 1], row, [0.5, 0, 0.25]);
    near(step(w), [0, 0.25, 0.625]);
    near(headingFor(w), [0.125, 0.375, 0.625]);
  });

  it("a person with no friends keeps their time, however flexible", () => {
    near(headingFor(world([0.3, 0, 1], [[1, 2]], [0, 0, 0])), [0.3, 0.5, 0.5]);
    const w = world([0.3], [], [0.4]);
    near(step(w), [0.3]);
    expect(simulateStubborn(w).outcome).toBe("agreed");
  });
});

describe("with no stubbornness it is the original model", () => {
  it.each(TIMES)("gives identical evenings in every earlier part (visitor %d)", (visitor) => {
    const none = new Array<number>(PEOPLE).fill(0);
    for (const w of [
      crowdWorld(town, visitor),
      joinedWorld(town, visitor, [[10, 25]]),
      joinedWorld(town, visitor, QUICKEST_FOUND),
    ]) {
      const original = simulate(w);
      const extended = simulateStubborn({ start: w.start, links: w.links, stubbornness: none });
      expect(extended.outcome).toBe("agreed");
      expect(extended.frames).toEqual(original.frames);
      near(extended.limits, original.limits as number[]);
    }
    const apart = streetsWorld(town, visitor);
    near(
      headingFor({ start: apart.start, links: apart.links, stubbornness: none }),
      simulate(apart).limits as number[],
    );
  });

  it("treats Olive as somebody 100% stubborn", () => {
    const w = oliveWorld(town, 0.8);
    const stubbornness = w.start.map((_, id) => (id === 1 ? 1 : 0));
    const run = simulateStubborn({ start: w.start, links: w.links, stubbornness });
    expect(run.frames).toEqual(simulate(w).frames);
    expect(run.limits.every((x) => Math.abs(x) < 1e-12)).toBe(true);
  });
});

describe("the stubborn town", () => {
  const runs = TIMES.flatMap((visitor) =>
    FRIENDSHIPS.flatMap((links) =>
      [0, 0.01, 0.05, 0.2, 0.5, 1].map((most) => {
        const w = stubbornWorld(town, visitor, links, most);
        return { w, links, most, run: simulateStubborn(w) };
      }),
    ),
  );

  it("gives each person a fixed share of the slider", () => {
    expect([...RELATIVE_STUBBORNNESS].sort((a, b) => a - b)).toEqual(
      Array.from({ length: PEOPLE }, (_, k) => k / (PEOPLE - 1)),
    );
    // Stored, so that a change to the draw cannot pass unnoticed.
    expect(RELATIVE_STUBBORNNESS.slice(0, 4).map((x) => Math.round(39 * x))).toMatchInlineSnapshot(`
      [
        16,
        24,
        38,
        6,
      ]
    `);
    expect(stubbornnessFor(0.5)).toEqual(RELATIVE_STUBBORNNESS.map((x) => x / 2));
    expect(stubbornnessFor(0).every((s) => s === 0)).toBe(true);
  });

  it("is heading for times that an evening leaves unchanged", () => {
    for (const { w, run } of runs) {
      const after = stubbornStep(run.limits, w.start, neighbours(PEOPLE, w.links), w.stubbornness);
      expect(distance(after, run.limits)).toBeLessThan(1e-12);
    }
  });

  it("never goes past anyone’s first choice, and never drifts away from where it is heading", () => {
    for (const { w, run } of runs) {
      const [low, high] = [Math.min(...w.start) - 1e-12, Math.max(...w.start) + 1e-12];
      let before = Number.POSITIVE_INFINITY;
      for (const frame of run.frames) {
        expect(Math.min(...frame) >= low && Math.max(...frame) <= high).toBe(true);
        const now = distance(frame, run.limits);
        expect(now).toBeLessThanOrEqual(before + 1e-12);
        before = now;
      }
    }
  });

  it("says settled or agreed only when it is, on the first evening it is", () => {
    for (const { run } of runs) {
      const done = (frame: Frame) =>
        run.outcome === "agreed"
          ? spread(frame) <= AGREE_WITHIN
          : distance(frame, run.limits) <= SETTLED_NEAR;
      expect(run.outcome).not.toBe("limit");
      expect(spread(run.limits) <= AGREE_WITHIN).toBe(run.outcome === "agreed");
      expect(run.frames.findIndex(done)).toBe(run.frames.length - 1);
    }
  });

  it("agrees with no stubbornness and a friendship, and disagrees once anyone holds on", () => {
    for (const { links, most, run } of runs) {
      expect(run.outcome).toBe(most === 0 && links.length > 0 ? "agreed" : "settled");
    }
  });

  it("is still settled long after we stop watching", () => {
    const { w, run } = runs.find(
      ({ links, most }) => links.length === 5 && most === 0.05,
    ) as (typeof runs)[number];
    let frame = run.frames.at(-1) as Frame;
    const listensTo = neighbours(PEOPLE, w.links);
    for (let k = 0; k < 5000; k++) frame = stubbornStep(frame, w.start, listensTo, w.stubbornness);
    near(frame, [...run.limits]);
    expect(spread(frame)).toBeGreaterThan(AGREE_WITHIN);
  });

  it("does not claim either when the limit comes first", () => {
    const run = simulateStubborn(stubbornWorld(town, 0.8, [[10, 25]], 0.05), 10);
    expect([run.outcome, eveningsIn(run)]).toEqual(["limit", 10]);
  });

  it("stays within the limit at every slider position", { timeout: 60_000 }, () => {
    for (let percentage = 0; percentage <= 100; percentage++) {
      for (const links of FRIENDSHIPS) {
        const run = simulateStubborn(stubbornWorld(town, 0.8, links, percentage / 100));
        expect(run.outcome).toBe(percentage === 0 && links.length > 0 ? "agreed" : "settled");
      }
    }
  });

  it.each([
    ["above 1", world([0, 1], pair, [1.1, 0])],
    ["below 0", world([0, 1], pair, [-0.1, 0])],
    ["not a number", world([0, 1], pair, [Number.NaN, 0])],
    ["missing", world([0, 1], pair, [0])],
    ["bad link", world([0, 1], [[0, 4]], [0, 0])],
  ])("refuses stubbornness that is %s", (_, bad) => {
    expect(() => simulateStubborn(bad)).toThrow();
  });
});

describe("challenge rules", () => {
  const five: Link[] = [...QUICKEST_FOUND];
  const attempt: Attempt = {
    links: five.slice(0, 4),
    evenings: 127,
    tries: 1,
    best: 127,
    single: 513,
    quickest: 88,
    dinner: "7:32",
  };

  it("refuses a missing person, a duplicate and a sixth friendship", () => {
    expect(addProblem([], 3, null)).toBe("missing");
    expect(addProblem([[3, 25]], 3, 25)).toBe("duplicate");
    expect(addProblem([[3, 25]], 3, 26)).toBeNull();
    expect(addProblem(five, 1, 21)).toBe("full");
  });

  it("sorts evenings into the three guesses", () => {
    expect([99, 100, 199, 200].map(guessFor)).toEqual([0, 1, 1, 2]);
  });

  it("notices when every friendship is on one person", () => {
    expect(allOnOne([[3, 25]])).toBe(false);
    expect(
      allOnOne([
        [3, 25],
        [3, 26],
      ]),
    ).toBe(true);
    expect(allOnOne(five)).toBe(false);
  });

  it("shows one note, in the agreed order", () => {
    const hub: Link[] = [
      [3, 25],
      [3, 26],
    ];
    const note = (change: Partial<Attempt>) => noteFor({ ...attempt, ...change });
    expect(note({ evenings: 553, best: 553, links: hub })).toContain("40 more than your one friendship");
    expect(note({ links: hub })).toContain("all two friendships on one person");
    expect(note({ best: 87 })).toBe("That beats the quickest we’d found.");
    expect(note({ best: 88 })).toBe("That matches the quickest we’ve found.");
    expect(note({ tries: 2 })).toContain("ten different people");
    expect(note({ tries: 3 })).toBe("The quickest five we’ve found take 88 evenings.");
    expect(note({ evenings: 513, best: 513 })).toBe("That’s the same as your one friendship.");
    expect(note({})).toContain("386 fewer than one friendship. Dinner is still 7:32");
  });
});

describe("flow through the last two parts", () => {
  const play = (state: State, ...actions: Action[]) => actions.reduce(reducer, state);
  const at = (act: State["act"]): State => ({ ...initialState, act, phase: "choose", visitor: 0.8 });
  const add = (early: number, late: number): Action[] => [
    { type: "PICK", street: "early", id: early },
    { type: "PICK", street: "late", id: late },
    { type: "ADD" },
  ];
  const go = (score: number | null): Action => ({ type: "START", lastStep: 9, skip: true, score });

  it("asks for one guess before the first try, and never again", () => {
    const ready = play(at("challenge"), ...add(1, 21));
    expect(play(ready, go(200))).toBe(ready);
    const guessed = play(ready, { type: "READY" }, { type: "GUESS", guess: 1 }, go(200), { type: "RETRY" });
    expect(guessed).toMatchObject({ phase: "choose", tries: 1, best: 200, links: [[1, 21]] });
    expect(play(guessed, go(150)).phase).toBe("revealed");
    expect(play(at("challenge"), { type: "READY" }).phase).toBe("choose");
  });

  it("keeps the best through slower tries and tries that reach the limit", () => {
    const first = play(
      at("challenge"),
      ...add(1, 21),
      { type: "READY" },
      { type: "GUESS", guess: 1 },
      go(150),
    );
    const slower = play(first, { type: "RETRY" }, go(180));
    expect(slower).toMatchObject({ best: 150, bestBefore: 150, tries: 2 });
    expect(play(slower, { type: "RETRY" }, go(null))).toMatchObject({ best: 150, tries: 3 });
    expect(play(slower, { type: "RETRY" }, go(120))).toMatchObject({ best: 120, bestBefore: 150 });
    expect(play(slower, { type: "START_OVER" })).toEqual(initialState);
  });

  it("holds at most five different friendships", () => {
    const full = play(at("challenge"), ...QUICKEST_FOUND.flatMap(([a, b]) => add(a, b)), ...add(0, 20));
    expect(full.links).toHaveLength(5);
    expect(play(full, { type: "REMOVE", index: 0 }, ...add(6, 25)).links).toHaveLength(4);
    expect(play(full, { type: "CLEAR" }).links).toEqual([]);
  });

  it("never lets the stubborn town touch the challenge’s best", () => {
    const state = { ...at("stubborn"), best: 109, tries: 2 };
    expect(play(state, go(5))).toMatchObject({ phase: "revealed", best: 109, tries: 2 });
  });

  it("puts everyone back when the slider moves, but not while they are moving", () => {
    const done = play(at("stubborn"), go(null));
    expect(play(done, { type: "SET_STUBBORN", stubborn: 60 })).toMatchObject({
      phase: "choose",
      step: 0,
      stubborn: 60,
    });
    const running = play(at("stubborn"), { type: "START", lastStep: 9, skip: false });
    expect(play(running, { type: "SET_STUBBORN", stubborn: 60 })).toBe(running);
    expect(play(at("challenge"), { type: "SET_STUBBORN", stubborn: 60 }).stubborn).toBe(20);
  });
});

it("prints small percentages with a decimal", () => {
  expect([0, 0.0041, 0.02, 0.923, 1].map(percent)).toEqual(["0%", "0.4%", "2%", "92%", "100%"]);
});
