import { type Dispatch, useEffect, useSyncExternalStore } from "react";
import type { Action, State } from "./flow";

/** Long enough for tables to fade and people to stand up before the first evening. */
export const STAND_UP = 300;

/** The only timer. It decides how fast evenings are shown, never what happens in them. */
export function usePlayback({ phase, step }: State, pace: number, dispatch: Dispatch<Action>) {
  useEffect(() => {
    if (phase !== "running") return;
    const timer = setTimeout(() => dispatch({ type: "TICK" }), step === 0 ? STAND_UP : pace);
    return () => clearTimeout(timer);
  }, [phase, step, pace, dispatch]);

  useEffect(() => {
    const pauseIfHidden = () => {
      if (document.hidden) dispatch({ type: "PAUSE" });
    };
    document.addEventListener("visibilitychange", pauseIfHidden);
    return () => document.removeEventListener("visibilitychange", pauseIfHidden);
  }, [dispatch]);
}

const QUERY = "(prefers-reduced-motion: reduce)";

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = matchMedia(QUERY);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => matchMedia(QUERY).matches,
  );
}
