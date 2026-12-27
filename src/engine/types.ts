/** Index into a world's people, 0 to 39. */
export type PersonId = number;
/** A dinner time from 0 (5:00 pm) to 1 (10:00 pm). */
export type Opinion = number;
/** A two-way friendship, smaller id first. */
export type Link = readonly [PersonId, PersonId];
/** Everyone's opinion on one evening. */
export type Frame = readonly Opinion[];

export interface World {
  readonly start: Frame;
  readonly links: readonly Link[];
  /** People who talk but never listen. */
  readonly immovable: readonly PersonId[];
}

export type Outcome =
  /** Everyone is within five minutes. */
  | "agreed"
  /** Groups with no contact have each settled. */
  | "separate"
  /** Linked people who never move want different times. */
  | "never"
  /** The step limit came first. This is not a split. */
  | "stillMoving";

export interface Run {
  /** frames[0] is the start; the last frame is the stopping evening. */
  readonly frames: readonly Frame[];
  readonly outcome: Outcome;
  /**
   * The exact time each person is heading for. The last frame is close to
   * this but not equal to it. Null for people pulled by rival immovables.
   */
  readonly limits: readonly (Opinion | null)[];
}
