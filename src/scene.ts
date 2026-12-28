import { PEOPLE, STREET, visitorSeat } from "./engine/town";
import type { Frame, Link, Opinion, PersonId, Run } from "./engine/types";
import { linkOf, type State } from "./flow";

export interface Table {
  readonly key: string;
  readonly ids: readonly PersonId[];
  readonly time: Opinion;
}

/** Everything the picture needs to draw one moment. It knows nothing about words or guesses. */
export interface Scene {
  /** Changes when the picture should fade to a new crowd. */
  readonly crowd: "group" | "streets" | "olive";
  readonly streets: boolean;
  readonly road: boolean;
  readonly times: Frame;
  /** Tables with people seated at them. */
  readonly tables: readonly Table[];
  /** Dashed outlines of where tables used to be. */
  readonly ghosts: readonly Table[];
  /** Where each person started, if trails are drawn. */
  readonly trailsFrom: Frame | null;
  readonly line: { readonly link: Link; readonly kind: "choosing" | "made" | "arc" } | null;
  readonly picked: readonly PersonId[];
  readonly streetTags: "scattered" | "seated" | null;
  /** Tables, lines and tags are fading out because people are about to move. */
  readonly leaving: boolean;
  readonly you: PersonId | null;
  readonly olive: boolean;
}

export interface Runs {
  readonly crowd: Run;
  readonly streets: Run;
  readonly friendship: Run | null;
  readonly olive: Run;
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
    line: null,
    picked: [],
    streetTags: null,
    leaving: false,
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

  if (act === "friendship") {
    const link = linkOf(state);
    const joined = runs.friendship;
    const together = revealed && joined?.outcome === "agreed";
    const apart = streetTables(runs.streets);
    return {
      ...base,
      crowd: "streets",
      streets: true,
      road: !together,
      you: visitorSeat(visitor),
      tables: together && joined ? townTable(joined) : revealed ? [] : apart,
      ghosts: revealed ? apart : [],
      trailsFrom: (moving || (revealed && !together)) && joined ? (joined.frames[0] as Frame) : null,
      line: link && { link, kind: together ? "arc" : phase === "choose" ? "choosing" : "made" },
      picked: [state.early, state.late].filter((id) => id !== null),
      streetTags: revealed ? null : "seated",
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
