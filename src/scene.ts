import { type StubbornRun, streetsAgree, stubbornnessFor } from "./engine/stubborn";
import { PEOPLE, STREET, visitorSeat } from "./engine/town";
import type { Frame, Link, Opinion, PersonId, Run } from "./engine/types";
import { linkOf, type State } from "./flow";

export interface Line {
  readonly link: Link;
  readonly kind: "choosing" | "made" | "arc";
  /** Matches the numbered list. Absent when there is only ever one friendship. */
  readonly number?: number;
}

export interface Table {
  readonly key: string;
  readonly ids: readonly PersonId[];
  readonly time: Opinion;
}

/** Everything the picture needs to draw one moment. It knows nothing about words or guesses. */
export interface Scene {
  /** Changes when the picture should fade to a new crowd. */
  readonly crowd: "group" | "streets" | "olive" | "stubborn";
  readonly streets: boolean;
  readonly road: boolean;
  readonly times: Frame;
  /** Tables with people seated at them. */
  readonly tables: readonly Table[];
  /** Dashed outlines of where tables used to be. */
  readonly ghosts: readonly Table[];
  /** Where each person started, if trails are drawn. */
  readonly trailsFrom: Frame | null;
  readonly lines: readonly Line[];
  /** People in a friendship, or about to be. Drawn larger. */
  readonly picked: readonly PersonId[];
  /** People chosen just now. Drawn with their names. */
  readonly named: readonly PersonId[];
  /** How stubborn each person is, where that is part of the story. */
  readonly stubbornness: readonly number[] | null;
  readonly streetTags: "scattered" | "seated" | null;
  /** Tables, lines and tags are fading out because people are about to move. */
  readonly leaving: boolean;
  /** A run has just ended. Lines wait for people to stop before they return. */
  readonly ended: boolean;
  readonly you: PersonId | null;
  readonly olive: boolean;
}

export interface Runs {
  readonly crowd: Run;
  readonly streets: Run;
  readonly friendship: Run | null;
  readonly olive: Run;
  readonly challenge: Run | null;
  readonly stubborn: StubbornRun;
}

const ALL = Array.from({ length: PEOPLE }, (_, id) => id);
const EARLY = ALL.slice(0, STREET);
const LATE = ALL.slice(STREET);

const limitAt = (run: Run, id: PersonId) => run.limits[id] as Opinion;

export function streetTables(streets: Run): Table[] {
  return [
    { key: "early", ids: EARLY, time: limitAt(streets, 0) },
    { key: "late", ids: LATE, time: limitAt(streets, STREET) },
  ];
}

const townTable = (run: Run): Table[] => [{ key: "town", ids: ALL, time: limitAt(run, 0) }];

/** `frame` is the evening being shown. `reduced` keeps the starting points visible in the result. */
export function sceneOf(state: State, runs: Runs, frame: Frame, reduced: boolean): Scene {
  const { act, phase } = state;
  const visitor = state.visitor as Opinion;
  const moving = phase === "running" || phase === "paused";
  const revealed = phase === "revealed";
  const base: Scene = {
    crowd: "group",
    streets: false,
    road: false,
    times: frame,
    tables: [],
    ghosts: [],
    trailsFrom: null,
    lines: [],
    picked: [],
    named: [],
    stubbornness: null,
    streetTags: null,
    leaving: false,
    ended: revealed,
    you: 0,
    olive: false,
  };

  if (act === "streets") {
    const settled = revealed && runs.streets.outcome !== "stillMoving";
    return {
      ...base,
      crowd: "streets",
      streets: true,
      road: true,
      you: visitorSeat(visitor),
      tables: settled ? streetTables(runs.streets) : [],
      trailsFrom: moving || (revealed && (reduced || !settled)) ? (runs.streets.frames[0] as Frame) : null,
      streetTags: moving ? null : settled ? "seated" : "scattered",
    };
  }

  const named = [state.early, state.late].filter((id) => id !== null);
  const draft = linkOf(state);
  const choosing: Line[] = draft && phase === "choose" ? [{ link: draft, kind: "choosing" }] : [];

  if (act === "friendship" || act === "challenge") {
    const joined = act === "friendship" ? runs.friendship : runs.challenge;
    const made = act === "challenge" ? state.links : state.friendship ? [state.friendship] : [];
    const together = revealed && joined?.outcome === "agreed";
    const apart = streetTables(runs.streets);
    const lines = made.map((link, k): Line => {
      const kind = together ? "arc" : "made";
      return act === "challenge" ? { link, kind, number: k + 1 } : { link, kind };
    });
    return {
      ...base,
      crowd: "streets",
      streets: true,
      road: !together,
      you: visitorSeat(visitor),
      tables: together && joined ? townTable(joined) : revealed ? [] : apart,
      ghosts: revealed ? apart : [],
      trailsFrom: (moving || (revealed && !together)) && joined ? (joined.frames[0] as Frame) : null,
      lines: [...lines, ...choosing],
      picked: [...made.flat(), ...named],
      named: phase === "choose" ? named : [],
      streetTags: revealed ? null : "seated",
      leaving: moving,
    };
  }

  if (act === "stubborn") {
    const { limits, outcome, frames } = runs.stubborn;
    const together = revealed && outcome === "agreed";
    const apart = revealed && outcome === "settled" && streetsAgree(limits);
    const middle = (part: Frame) => (Math.min(...part) + Math.max(...part)) / 2;
    const tables: Table[] = together
      ? [{ key: "town", ids: ALL, time: middle(limits) }]
      : apart
        ? [
            { key: "early", ids: EARLY, time: middle(limits.slice(0, STREET)) },
            { key: "late", ids: LATE, time: middle(limits.slice(STREET)) },
          ]
        : [];
    const kind = together ? "arc" : "made";
    return {
      ...base,
      crowd: "stubborn",
      streets: true,
      road: !together,
      you: visitorSeat(visitor),
      tables,
      // Without a table, trails show how far each person came from their first choice.
      trailsFrom: moving || (revealed && (reduced || tables.length === 0)) ? (frames[0] as Frame) : null,
      lines: [...state.links.map((link, k): Line => ({ link, kind, number: k + 1 })), ...choosing],
      picked: [...state.links.flat(), ...named],
      named,
      stubbornness: stubbornnessFor(state.stubborn / 100),
      streetTags: moving || together ? null : apart ? "seated" : "scattered",
      leaving: moving,
    };
  }

  const olive = act === "olive" || act === "closing";
  const run = olive ? runs.olive : runs.crowd;
  const seated = act === "closing" || (revealed && run.outcome === "agreed");
  return {
    ...base,
    crowd: olive ? "olive" : "group",
    olive,
    you: act === "opening" ? null : 0,
    tables: seated ? townTable(run) : [],
    trailsFrom: moving || (revealed && (reduced || !seated)) ? (run.frames[0] as Frame) : null,
  };
}
