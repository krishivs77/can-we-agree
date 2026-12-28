import { STREET } from "./engine/town";
import type { Link, Opinion, PersonId } from "./engine/types";
import { nameOf } from "./layout";

export function clock(time: Opinion): string {
  const minutes = Math.round(300 * time);
  return `${5 + Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Within five minutes, the same cut-off the page uses for agreement. */
const nearly = (a: Opinion, b: Opinion) => Math.abs(a - b) <= 1 / 60 + 1e-9;

export const streetOf = (visitor: Opinion) => (visitor <= 0.5 ? "Early Street" : "Late Street");

export const GUESSES = {
  crowd: {
    question: "What happens?",
    options: ["They agree on one time", "They split into two groups", "They never settle"],
    replies: [
      "You guessed one time, and that’s what happened.",
      "You guessed two groups. Everyone was linked through somebody, so they became one.",
      "You guessed they’d never settle. Each evening brought them a little closer.",
    ],
  },
  friendship: {
    question: "What will one friendship do?",
    options: ["Nothing much", "They meet partway, then stop", "One dinner for the whole town"],
    replies: [
      "You guessed nothing much. On any one evening, you’d be right. One friendship was enough. It was just slow.",
      "You guessed they’d stop partway. They were only slow. One friendship was enough.",
      "You guessed one dinner, and that’s what happened. One friendship was enough. It was just slow.",
    ],
  },
  olive: {
    question: "Where does everyone end up?",
    options: ["They ignore Olive", "Somewhere in between", "Five o’clock, all of them"],
    replies: [
      "You guessed they’d ignore Olive. Olive never moved, so everyone else did.",
      "You guessed somewhere in between. Olive never moved, so everyone else did.",
      "You guessed five o’clock. Olive never moved, so everyone else did.",
    ],
  },
} as const;

export const CHALLENGE_GUESSES = {
  question: "How many evenings will it take?",
  options: ["Fewer than 100", "100 to 199", "200 or more"],
} as const;

export const KNOWS_NOTE = "“Knows 5” means 5 neighbours to talk to.";

/** What agreement and the time on the table mean, shown with every result. */
export const WITHIN_FIVE =
  "Everyone is now within five minutes. The table shows the exact time they keep closing in on.";
export const WITHIN_FIVE_STREETS =
  "Each street is now within five minutes. The tables show the exact times they keep closing in on.";

export function personalLine(visitor: Opinion, limit: Opinion): string {
  if (nearly(visitor, limit)) return `You wanted ${clock(visitor)}, and you nearly got it: ${clock(limit)}.`;
  return `You wanted ${clock(visitor)}. You got ${clock(limit)}.`;
}

export function oliveLine(visitor: Opinion): string {
  return visitor === 0 ? "You wanted five too." : personalLine(visitor, 0);
}

export function streetLine(visitor: Opinion, limit: Opinion): string {
  if (nearly(visitor, limit)) {
    return `You wanted ${clock(visitor)}, and your street nearly agrees: ${clock(limit)}.`;
  }
  return `You wanted ${clock(visitor)}. Your street eats at ${clock(limit)}.`;
}

export function homeLine(visitor: Opinion): string {
  if (visitor === 0.5) return "You want 7:30, right in the middle. We put you on Early Street.";
  return `You still want ${clock(visitor)}, so you live on ${streetOf(visitor)}.`;
}

export function personLabel(id: PersonId, you: PersonId): string {
  return id === you ? `you (${nameOf(id)})` : nameOf(id);
}

export function friendsTitle([early, late]: Link, you: PersonId): string {
  // A name never breaks across two lines of a headline.
  const name = (id: PersonId) => nameOf(id).replace(" ", "\u00a0");
  if (early === you) return `You and ${name(late)} are friends.`;
  if (late === you) return `You and ${name(early)} are friends.`;
  return `${name(early)} and ${name(late)} are friends.`;
}

/** Small shares keep a decimal, so that 0.4% is not shown as 0%. */
export function percent(share: number): string {
  const value = 100 * share;
  return `${value < 10 ? Number(value.toFixed(1)) : Math.round(value)}%`;
}

export const bothNames = ([early, late]: Link, you: PersonId) =>
  `${personLabel(early, you)} and ${personLabel(late, you)}`;

/** Between the earliest and the latest person. */
export const minutesBetween = (frame: readonly Opinion[]) =>
  Math.round(300 * (Math.max(...frame) - Math.min(...frame)));

/** Between the middles of the two streets. */
export function minutesApart(frame: readonly Opinion[]): number {
  const mean = (part: readonly Opinion[]) => part.reduce((sum, x) => sum + x, 0) / part.length;
  return Math.round(300 * Math.abs(mean(frame.slice(STREET)) - mean(frame.slice(0, STREET))));
}

export function stillMovingLine(frame: readonly Opinion[]): string {
  return `They’re ${minutesBetween(frame)} minutes apart, and we stopped counting there. This isn’t a split. They just haven’t finished.`;
}

export const HOW_IT_WORKS = [
  "Each evening, everyone keeps half of their own time and takes half from the average of the people they listen to. The only exception is someone who never moves.",
  "If everyone is connected, even by one friendship, and nobody is immovable or stubborn, this rule always ends in agreement, though it can take a very long time. Slow is not the same as stuck. If two groups have no contact, they settle separately.",
  "If exactly one person never moves, everyone linked to them, directly or through others, eventually comes to that person’s time. If two people never move and want different times, the town never agrees. Everyone else settles somewhere between them, usually at different times.",
  "When nobody is immovable, people with more connections count for more, so the final time usually isn’t a simple average.",
  "We call it agreed when the earliest and latest are within five minutes of each other. They keep getting closer after that without ever matching exactly. The time on the table is the one they are closing in on.",
  "An “evening” is one step of the arithmetic, not a real day. The counts come from one made-up town of 40 people. Another town would give different numbers.",
  "In the last part, people can also be stubborn. Someone who is 40% stubborn takes 40% of each evening’s time from their first choice, and the other 60% from the usual rule. At 0% it is exactly the usual rule. At 100% they never move, like Olive.",
  "With stubborn people, a town can be fully connected and still never agree. Everyone ends up at a fixed time of their own. We work those times out directly, and say people have settled only once everyone is within half a minute of theirs. After that, nobody drifts further away. This part is based on a model by Noah Friedkin and Eugene Johnsen (1990). Here, stubbornness varies from person to person.",
  "The model can’t tell you whether agreeing is a good thing, and it doesn’t show that connecting real communities reduces real disagreement.",
] as const;

export const LIMITS =
  "This is a simplified mathematical model, not a prediction about real people. Real people change their minds for reasons this leaves out, and sometimes don’t, or shouldn’t.";
