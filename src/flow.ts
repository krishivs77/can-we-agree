import { addProblem } from "./challenge";
import type { Link, Opinion, PersonId } from "./engine/types";

export type Act =
  "opening" | "crowd" | "streets" | "friendship" | "olive" | "challenge" | "stubborn" | "closing";
export const ACTS: readonly Act[] = [
  "opening",
  "crowd",
  "streets",
  "friendship",
  "olive",
  "challenge",
  "stubborn",
  "closing",
];

/** "choose" exists only where the visitor connects people. */
export type Phase = "choose" | "setup" | "running" | "paused" | "revealed";

/** Only what cannot be worked out from something else. Runs and positions are derived. */
export interface State {
  readonly act: Act;
  readonly phase: Phase;
  readonly visitor: Opinion | null;
  readonly guess: number | null;
  /** The two people picked for the friendship, one per street. */
  readonly early: PersonId | null;
  readonly late: PersonId | null;
  /** Their one friendship, once made in part 3. */
  readonly friendship: Link | null;
  /** Up to five friendships, for the last two parts. */
  readonly links: readonly Link[];
  readonly tries: number;
  /** Fewest evenings in the challenge, and what it was before the latest try. Never from part 6. */
  readonly best: number | null;
  readonly bestBefore: number | null;
  /** Evenings the current try will take, or null if it reaches the limit. */
  readonly score: number | null;
  /** The slider in part 6, as a whole percentage. */
  readonly stubborn: number;
  /** Position in the list of shown evenings, not the evening itself. */
  readonly step: number;
  readonly lastStep: number;
}

export type Action =
  | { type: "CHOOSE_TIME"; visitor: Opinion }
  | { type: "CHANGE_TIME" }
  | { type: "PICK"; id: PersonId | null; street: "early" | "late" }
  | { type: "MAKE_FRIENDS" }
  | { type: "ADD" }
  | { type: "REMOVE"; index: number }
  | { type: "CLEAR" }
  /** Ends the first set-up of the challenge and asks for a guess. */
  | { type: "READY" }
  | { type: "SET_STUBBORN"; stubborn: number }
  | { type: "CHANGE_FRIENDS" }
  | { type: "GUESS"; guess: number }
  /** `skip` goes straight to the result, for reduced motion. */
  | { type: "START"; lastStep: number; skip: boolean; score?: number | null }
  | { type: "TICK" }
  | { type: "PAUSE" }
  | { type: "RESUME" }
  | { type: "SKIP" }
  /** Back to setting up the same part, with friendships kept. */
  | { type: "RETRY" }
  | { type: "NEXT_ACT" }
  | { type: "START_OVER" };

export const initialState: State = {
  act: "opening",
  phase: "setup",
  visitor: null,
  guess: null,
  early: null,
  late: null,
  friendship: null,
  links: [],
  tries: 0,
  best: null,
  bestBefore: null,
  score: null,
  stubborn: 20,
  step: 0,
  lastStep: 0,
};

/** The friendship, once both people are picked. Early ids are always the smaller. */
export function linkOf({ early, late }: Pick<State, "early" | "late">): Link | null {
  return early !== null && late !== null ? [early, late] : null;
}

const NEEDS_GUESS: readonly Act[] = ["crowd", "friendship", "olive", "challenge"];
const STARTS_CHOOSING: readonly Act[] = ["friendship", "challenge", "stubborn"];
const connects = (act: Act) => act === "challenge" || act === "stubborn";

function enter(state: State, act: Act): State {
  const phase = STARTS_CHOOSING.includes(act) ? "choose" : "setup";
  return { ...state, act, phase, guess: null, early: null, late: null, score: null, step: 0, lastStep: 0 };
}

function canStart({ act, phase, guess, links, tries }: State): boolean {
  if (act === "stubborn") return phase === "choose";
  // After the first try, a set of friendships runs straight away.
  if (act === "challenge" && phase === "choose") return tries > 0 && links.length > 0;
  if (phase !== "setup" || act === "opening" || act === "closing") return false;
  return guess !== null || !NEEDS_GUESS.includes(act);
}

function reveal(state: State): State {
  const done: State = { ...state, step: state.lastStep, phase: "revealed" };
  if (state.act !== "challenge") return done;
  const { best, score } = state;
  return {
    ...done,
    tries: state.tries + 1,
    bestBefore: best,
    best: score === null ? best : Math.min(score, best ?? score),
  };
}

/** Anything not listed for the current phase leaves the state unchanged. */
export function reducer(state: State, action: Action): State {
  const { act, phase } = state;
  switch (action.type) {
    case "CHOOSE_TIME":
      return act === "opening" ? enter({ ...state, visitor: action.visitor }, "crowd") : state;
    case "CHANGE_TIME":
      return act === "crowd" && phase === "setup" ? initialState : state;
    case "PICK":
      // In part 6 people can also be looked up once they have settled.
      return phase === "choose" || (act === "stubborn" && phase === "revealed")
        ? { ...state, [action.street]: action.id }
        : state;
    case "MAKE_FRIENDS":
      return act === "friendship" && phase === "choose" && linkOf(state)
        ? { ...state, phase: "setup", friendship: linkOf(state) }
        : state;
    case "ADD": {
      const link = linkOf(state);
      if (!connects(act) || phase !== "choose" || !link || addProblem(state.links, ...link)) return state;
      return { ...state, links: [...state.links, link], early: null, late: null };
    }
    case "REMOVE":
      return connects(act) && phase === "choose"
        ? { ...state, links: state.links.filter((_, k) => k !== action.index) }
        : state;
    case "CLEAR":
      return connects(act) && phase === "choose" ? { ...state, links: [] } : state;
    case "READY":
      return act === "challenge" && phase === "choose" && state.tries === 0 && state.links.length > 0
        ? { ...state, phase: "setup", guess: null, early: null, late: null }
        : state;
    case "SET_STUBBORN":
      // Changing the people always puts them back at their first choice.
      return act === "stubborn" && (phase === "choose" || phase === "revealed")
        ? { ...state, phase: "choose", step: 0, lastStep: 0, stubborn: action.stubborn }
        : state;
    case "CHANGE_FRIENDS":
      if (phase !== "setup" || (act !== "friendship" && act !== "challenge")) return state;
      return {
        ...state,
        phase: "choose",
        guess: null,
        friendship: act === "friendship" ? null : state.friendship,
      };
    case "GUESS":
      return phase === "setup" && NEEDS_GUESS.includes(act) ? { ...state, guess: action.guess } : state;
    case "START": {
      if (!canStart(state)) return state;
      const { lastStep, skip, score = null } = action;
      const ready: State = { ...state, step: 0, lastStep, score, early: null, late: null };
      return skip || lastStep === 0 ? reveal(ready) : { ...ready, phase: "running" };
    }
    case "TICK": {
      if (phase !== "running") return state;
      const step = state.step + 1;
      return step >= state.lastStep ? reveal(state) : { ...state, step };
    }
    case "PAUSE":
      return phase === "running" ? { ...state, phase: "paused" } : state;
    case "RESUME":
      return phase === "paused" ? { ...state, phase: "running" } : state;
    case "SKIP":
      return phase === "running" || phase === "paused" ? reveal(state) : state;
    case "RETRY":
      return phase === "revealed" && connects(act)
        ? { ...state, phase: "choose", step: 0, lastStep: 0, early: null, late: null }
        : state;
    case "NEXT_ACT": {
      const next = ACTS[ACTS.indexOf(act) + 1];
      return phase === "revealed" && next ? enter(state, next) : state;
    }
    case "START_OVER":
      return initialState;
  }
}
