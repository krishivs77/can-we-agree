import type { Link, Opinion, PersonId } from "./engine/types";

export type Act = "opening" | "crowd" | "streets" | "friendship" | "olive" | "closing";
export const ACTS: readonly Act[] = ["opening", "crowd", "streets", "friendship", "olive", "closing"];

/** "choose" exists only in the friendship act. */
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
  /** Position in the list of shown evenings, not the evening itself. */
  readonly step: number;
  readonly lastStep: number;
}

export type Action =
  | { type: "CHOOSE_TIME"; visitor: Opinion }
  | { type: "CHANGE_TIME" }
  | { type: "PICK"; id: PersonId | null; street: "early" | "late" }
  | { type: "MAKE_FRIENDS" }
  | { type: "CHANGE_FRIENDS" }
  | { type: "GUESS"; guess: number }
  /** `skip` goes straight to the result, for reduced motion. */
  | { type: "START"; lastStep: number; skip: boolean }
  | { type: "TICK" }
  | { type: "PAUSE" }
  | { type: "RESUME" }
  | { type: "SKIP" }
  | { type: "NEXT_ACT" }
  | { type: "START_OVER" };

export const initialState: State = {
  act: "opening",
  phase: "setup",
  visitor: null,
  guess: null,
  early: null,
  late: null,
  step: 0,
  lastStep: 0,
};

/** The friendship, once both people are picked. Early ids are always the smaller. */
export function linkOf({ early, late }: Pick<State, "early" | "late">): Link | null {
  return early !== null && late !== null ? [early, late] : null;
}

const NEEDS_GUESS: readonly Act[] = ["crowd", "friendship", "olive"];

function enter(state: State, act: Act): State {
  return {
    ...state,
    act,
    phase: act === "friendship" ? "choose" : "setup",
    guess: null,
    step: 0,
    lastStep: 0,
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
      return phase === "choose" ? { ...state, [action.street]: action.id } : state;
    case "MAKE_FRIENDS":
      return phase === "choose" && linkOf(state) ? { ...state, phase: "setup" } : state;
    case "CHANGE_FRIENDS":
      return act === "friendship" && phase === "setup" ? { ...state, phase: "choose", guess: null } : state;
    case "GUESS":
      return phase === "setup" && NEEDS_GUESS.includes(act) ? { ...state, guess: action.guess } : state;
    case "START": {
      const ready =
        act !== "opening" && act !== "closing" && (state.guess !== null || !NEEDS_GUESS.includes(act));
      if (phase !== "setup" || !ready) return state;
      const done = action.skip || action.lastStep === 0;
      return {
        ...state,
        phase: done ? "revealed" : "running",
        step: done ? action.lastStep : 0,
        lastStep: action.lastStep,
      };
    }
    case "TICK": {
      if (phase !== "running") return state;
      const step = state.step + 1;
      return step >= state.lastStep
        ? { ...state, step: state.lastStep, phase: "revealed" }
        : { ...state, step };
    }
    case "PAUSE":
      return phase === "running" ? { ...state, phase: "paused" } : state;
    case "RESUME":
      return phase === "paused" ? { ...state, phase: "running" } : state;
    case "SKIP":
      return phase === "running" || phase === "paused"
        ? { ...state, step: state.lastStep, phase: "revealed" }
        : state;
    case "NEXT_ACT": {
      const next = ACTS[ACTS.indexOf(act) + 1];
      return phase === "revealed" && next ? enter(state, next) : state;
    }
    case "START_OVER":
      return initialState;
  }
}
