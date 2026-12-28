import { describe, expect, it } from "vitest";
import { clock, friendsTitle, homeLine, oliveLine, personalLine } from "./copy";
import { evenings, simulate } from "./engine/simulate";
import { simulateStubborn, stubbornWorld } from "./engine/stubborn";
import { buildTown, crowdWorld, joinedWorld, oliveWorld, PEOPLE, STREET, streetsWorld } from "./engine/town";
import { type Action, initialState, reducer, type State } from "./flow";
import {
  boardHeight,
  columnOf,
  freeSpot,
  geometryFor,
  nameOf,
  nearestPerson,
  seatOffset,
  streetInOrder,
  xOf,
  yOf,
} from "./layout";
import { chooseFrames, frameTime, LONGEST_RUN, skipsEvenings } from "./playback";
import { sceneOf } from "./scene";

const town = buildTown();
const play = (state: State, ...actions: Action[]) => actions.reduce(reducer, state);
const crowd = play(initialState, { type: "CHOOSE_TIME", visitor: 0.8 });
const start = (lastStep: number, skip = false): Action => ({ type: "START", lastStep, skip });
const guess: Action = { type: "GUESS", guess: 1 };
const toChoosing = play(crowd, guess, start(5, true), { type: "NEXT_ACT" }, start(5, true), {
  type: "NEXT_ACT",
});
const picks: Action[] = [
  { type: "PICK", street: "early", id: 10 },
  { type: "PICK", street: "late", id: 25 },
];

describe("playback", () => {
  it("shows the first and last evening, in order, for every length", () => {
    for (let last = 0; last <= 2000; last++) {
      const shown = chooseFrames(last);
      expect(shown[0]).toBe(0);
      expect(shown.at(-1)).toBe(last);
      expect(shown.every((x, i) => i === 0 || x > (shown[i - 1] as number))).toBe(true);
      expect((shown.length - 1) * frameTime(shown)).toBeLessThanOrEqual(LONGEST_RUN);
    }
  });

  it("skips nothing in a short run and says so in a long one", () => {
    expect(skipsEvenings(chooseFrames(19))).toBe(false);
    expect(skipsEvenings(chooseFrames(513))).toBe(true);
    expect(chooseFrames(513).length - 1).toBe(68);
  });
});

describe("flow", () => {
  it("needs a guess before anyone moves", () => {
    expect(play(crowd, start(5))).toBe(crowd);
    expect(play(crowd, guess, start(5)).phase).toBe("running");
  });

  it("gives the same result by watching, skipping or reduced motion", () => {
    const ready = play(crowd, guess);
    const watched = play(ready, start(2), { type: "TICK" }, { type: "TICK" });
    const skipped = play(ready, start(2), { type: "PAUSE" }, { type: "SKIP" });
    expect(watched).toEqual(skipped);
    expect(play(ready, start(2, true))).toEqual(watched);
  });

  it("holds still while paused, and only then continues", () => {
    const paused = play(crowd, guess, start(9), { type: "TICK" }, { type: "PAUSE" });
    expect(play(paused, { type: "TICK" })).toBe(paused);
    expect(play(paused, { type: "RESUME" }, { type: "TICK" }).step).toBe(2);
  });

  it("makes a friendship only when both people are picked", () => {
    expect(toChoosing).toMatchObject({ act: "friendship", phase: "choose" });
    const one = play(toChoosing, picks[0] as Action, { type: "MAKE_FRIENDS" });
    expect(one.phase).toBe("choose");
    const made = play(toChoosing, ...picks, { type: "MAKE_FRIENDS" });
    expect(made).toMatchObject({ phase: "setup", early: 10, late: 25 });
    expect(play(made, { type: "CHANGE_FRIENDS" })).toMatchObject({ phase: "choose", early: 10 });
  });

  it("clears everything when starting again, and ignores events out of place", () => {
    expect(play(toChoosing, ...picks, { type: "START_OVER" })).toEqual(initialState);
    expect(play(initialState, { type: "TICK" }, { type: "SKIP" }, { type: "NEXT_ACT" })).toBe(initialState);
    expect(play(toChoosing, { type: "CHOOSE_TIME", visitor: 0 })).toBe(toChoosing);
  });
});

describe("layout", () => {
  it("gives everyone their own column", () => {
    for (const streets of [true, false]) {
      const columns = Array.from({ length: PEOPLE }, (_, id) => columnOf(id, streets));
      expect(new Set(columns).size).toBe(PEOPLE);
    }
    expect([nameOf(10), nameOf(25), nameOf(0), nameOf(20)]).toEqual([
      "Early 1",
      "Late 7",
      "Early 11",
      "Late 12",
    ]);
    expect(streetInOrder(STREET).map(nameOf)[19]).toBe("Late 20");
  });

  it("fits a full table at every time, from the smallest phone to a desktop", () => {
    for (const [width, height] of [
      [320, 300],
      [390, 300],
      [599, 300],
      [600, 400],
      [780, 700],
    ] as const) {
      const g = geometryFor(width, height);
      for (const time of [0, 1]) {
        for (let id = 0; id < PEOPLE; id++) {
          const y = yOf(g, time) + seatOffset(g, id, true);
          expect(y - g.radius).toBeGreaterThan(0);
          expect(y + g.radius).toBeLessThan(height);
          expect(xOf(g, id, true) + g.radius).toBeLessThan(width);
        }
      }
      expect(2 * g.radius).toBeLessThan(2 * g.pitch);
      // Two street tables never touch, for any visitor.
      for (let k = 0; k <= 10; k++) {
        const { limits } = simulate(streetsWorld(town, k / 10));
        const gap = yOf(g, limits[STREET] as number) - yOf(g, limits[0] as number);
        expect(gap).toBeGreaterThan(2 * (boardHeight(g) / 2 + 2 * g.radius + 2));
      }
    }
  });

  it("finds the seated person nearest a tap", () => {
    const g = geometryFor(320, 300);
    for (let id = 0; id < PEOPLE; id++) {
      const seat = (person: number) => yOf(g, person < STREET ? 0.24 : 0.77) + seatOffset(g, person, true);
      expect(nearestPerson(g, xOf(g, id, true) + 1, seat(id) - 2, seat)).toBe(id);
    }
  });

  it("keeps the tag beside a scattered visitor inside the picture", () => {
    const g = geometryFor(320, 300);
    for (let k = 0; k <= 10; k++) {
      const { start: times } = crowdWorld(town, k / 10);
      const [dx, dy] = freeSpot(g, 0, times, false, 18);
      const [x, y] = [xOf(g, 0, false) + dx, yOf(g, k / 10) + dy];
      expect(x - 18 >= g.left && x + 18 <= g.width && y >= 12 && y <= g.height - 12).toBe(true);
    }
  });
});

describe("words and pictures match the run", () => {
  it("prints times on the clock", () => {
    expect([0, 0.5, 0.8, 1].map(clock)).toEqual(["5:00", "7:30", "9:00", "10:00"]);
  });

  it("covers the special visitors", () => {
    expect(oliveLine(0)).toBe("You wanted five too.");
    expect(personalLine(0.5, 0.494)).toContain("nearly got it");
    expect(personalLine(0.8, 0.5)).toBe("You wanted 9:00. You got 7:30.");
    expect(homeLine(0.5)).toContain("right in the middle");
    expect(friendsTitle([0, 25], 0)).toBe("You and Late\u00a07 are friends.");
  });

  it("is right to say every friendship takes well over a year", { timeout: 60_000 }, () => {
    let fewest = Number.POSITIVE_INFINITY;
    for (let k = 0; k <= 10; k++) {
      // The ends and middle of the day cover the extremes; the engine tests cover every pair at 9:00.
      for (let early = 0; early < STREET; early += k === 8 ? 1 : 5) {
        for (let late = STREET; late < PEOPLE; late++) {
          const run = simulate(joinedWorld(town, k / 10, [[early, late]]));
          expect(run.outcome).toBe("agreed");
          fewest = Math.min(fewest, evenings(run));
        }
      }
    }
    expect(fewest).toBeGreaterThanOrEqual(400);
  });

  it("never draws a friendship line or a table while people move", () => {
    const visitor = 0.8;
    const runs = {
      crowd: simulate(crowdWorld(town, visitor)),
      streets: simulate(streetsWorld(town, visitor)),
      friendship: simulate(joinedWorld(town, visitor, [[10, 25]])),
      challenge: null,
      stubborn: simulateStubborn(stubbornWorld(town, visitor, [], 0.2)),
      olive: simulate(oliveWorld(town, visitor)),
    };
    const made = play(toChoosing, ...picks, { type: "MAKE_FRIENDS" }, guess);
    const frame = runs.friendship.frames[100] as readonly number[];
    const moving = sceneOf(play(made, start(68)), runs, frame, false);
    expect(moving.leaving).toBe(true);
    expect(moving.trailsFrom).not.toBeNull();
    const done = sceneOf(play(made, start(68, true)), runs, frame, false);
    expect(done).toMatchObject({ leaving: false, road: false, lines: [{ kind: "arc" }] });
    expect(done.tables).toHaveLength(1);
    expect(done.ghosts.map(({ time }) => clock(time))).toEqual(["6:12", "8:52"]);
  });

  it("keeps the starting points visible with reduced motion", () => {
    const runs = {
      crowd: simulate(crowdWorld(town, 0.8)),
      streets: simulate(streetsWorld(town, 0.8)),
      friendship: null,
      challenge: null,
      stubborn: simulateStubborn(stubbornWorld(town, 0.8, [], 0.2)),
      olive: simulate(oliveWorld(town, 0.8)),
    };
    const done = play(crowd, guess, start(19, true));
    const frame = runs.crowd.frames.at(-1) as readonly number[];
    expect(sceneOf(done, runs, frame, true).trailsFrom).toEqual(runs.crowd.frames[0]);
    expect(sceneOf(done, runs, frame, false).trailsFrom).toBeNull();
  });
});
