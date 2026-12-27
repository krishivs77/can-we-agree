/** Longest a run may play, in milliseconds. Pauses do not count. */
export const LONGEST_RUN = 11_500;

/**
 * Which evenings to show: every one at first, then each step 7% further than
 * the last. Always includes the start and the final evening.
 */
export function chooseFrames(last: number): number[] {
  const shown = [0];
  let at = 0;
  while (at < last) {
    at = Math.min(last, Math.max(at + 1, Math.round(at * 1.07)));
    shown.push(at);
  }
  return shown;
}

/** Milliseconds per shown evening. Short runs, where nothing is skipped, go slower. */
export function frameTime(shown: readonly number[]): number {
  const steps = Math.max(1, shown.length - 1);
  return Math.min(skipsEvenings(shown) ? 140 : 240, Math.floor(LONGEST_RUN / steps));
}

export function skipsEvenings(shown: readonly number[]): boolean {
  return shown.length - 1 < (shown.at(-1) ?? 0);
}
