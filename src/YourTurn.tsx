import { type Dispatch, type FormEvent, type ReactNode, type RefObject, useEffect, useRef } from "react";
import {
  addProblem,
  guessFor,
  MOST_FRIENDSHIPS,
  NUMBER_WORDS,
  noteFor,
  type Problem,
  QUICKEST_FOUND,
} from "./challenge";
import {
  bothNames,
  CHALLENGE_GUESSES,
  clock,
  KNOWS_NOTE,
  minutesApart,
  minutesBetween,
  percent,
  personLabel,
  stillMovingLine,
} from "./copy";
import { evenings, simulate } from "./engine/simulate";
import { eveningsIn, RELATIVE_STUBBORNNESS, streetsAgree } from "./engine/stubborn";
import { joinedWorld, STREET, type Town, visitorSeat } from "./engine/town";
import type { Frame, Opinion, PersonId } from "./engine/types";
import { type Action, linkOf, type State } from "./flow";
import { streetInOrder } from "./layout";
import { Legend } from "./Stage";
import type { Runs } from "./scene";

export interface Words {
  title: string;
  lead: ReactNode;
  /** Describes the picture to people who cannot see it. */
  picture: string;
  /** Announced once, when a result appears. */
  result: string;
}

export interface PartProps {
  state: State;
  runs: Runs;
  start: (event?: FormEvent) => void;
  dispatch: Dispatch<Action>;
  /** Shows a short message and announces it. */
  notify: (message: string) => void;
  notice: string;
  knows: readonly number[];
}

const plural = (count: number) => (count === 1 ? "1 friendship" : `${count} friendships`);
const you = (state: State) => visitorSeat(state.visitor as Opinion);

function linksInWords(state: State): string {
  if (state.links.length === 0) return "No friendships cross the road.";
  const names = state.links.map((link) => bothNames(link, you(state))).join(", ");
  return `${plural(state.links.length)} cross${state.links.length === 1 ? "es" : ""} the road: ${names}.`;
}

/** Part 5. */
export function challengeWords(state: State, runs: Runs, frame: Frame, evening: number): Words {
  const single = runs.friendship ? evenings(runs.friendship) : 0;
  const apart = `Early Street’s table is at ${clock(runs.streets.limits[0] as Opinion)} and Late Street’s is at ${clock(runs.streets.limits[STREET] as Opinion)}.`;
  const picture = `${apart} ${linksInWords(state)}`;
  const run = runs.challenge;
  if (state.phase === "running" || state.phase === "paused") {
    return {
      title: `Evening ${evening}`,
      lead: <p>The streets are still {minutesApart(frame)} minutes apart.</p>,
      picture: "People moving up and down as they change their minds.",
      result: "",
    };
  }
  if (state.phase === "revealed" && run) {
    const count = evenings(run);
    if (state.score === null) {
      const title = `Still moving after ${count.toLocaleString("en")} evenings.`;
      const line = `${stillMovingLine(frame)} This try doesn’t count towards your best.`;
      return { title, lead: <p>{line}</p>, picture, result: `${title} ${line}` };
    }
    const time = clock(run.limits[0] as Opinion);
    return {
      title: `Together in ${count} evenings.`,
      lead: <p className="strong">{compared(state, count)}</p>,
      picture: `All 40 people seated at one long table at ${time}. ${linksInWords(state)}`,
      result: `Together in ${count} evenings with ${plural(state.links.length)}. Your one friendship took ${single}. Your best is ${state.best}.`,
    };
  }
  if (state.phase === "setup") {
    const word = NUMBER_WORDS[state.links.length] as string;
    return {
      title: `${word[0]?.toUpperCase()}${word.slice(1)} friendship${state.links.length === 1 ? "" : "s"}.`,
      lead: <p>Everyone talks as before.</p>,
      picture,
      result: "",
    };
  }
  return {
    title: "Can you bring the town together in fewer evenings?",
    lead: <p>Use up to five. Your one friendship took {single}.</p>,
    picture,
    result: "",
  };
}

/** The line under the headline after a try. */
function compared({ tries, guess, best, bestBefore }: State, count: number): string {
  if (tries === 1 && guess !== null) {
    const option = CHALLENGE_GUESSES.options[guess] as string;
    const said = `You guessed ${option[0]?.toLowerCase()}${option.slice(1)}`;
    return guess === guessFor(count) ? `${said}, and that’s what happened.` : `${said}.`;
  }
  if (bestBefore === null || count < bestBefore) return "Your best so far.";
  return count === bestBefore ? "The same as your best." : `Your best is still ${best}.`;
}

export function Challenge(props: PartProps & { town: Town }) {
  const { state, runs, start, dispatch, notify, town } = props;
  const { phase, links, tries, best, bestBefore } = state;

  if (phase === "revealed" && runs.challenge && runs.friendship) {
    const count = evenings(runs.challenge);
    const single = evenings(runs.friendship);
    const improved = bestBefore !== null && count < bestBefore;
    const rows: [string, number][] = [
      [`This try, ${plural(links.length)}`, count],
      ["Your one friendship", single],
    ];
    if (best !== null) {
      rows.push(improved ? ["Your best before this", bestBefore] : ["Your best so far", best]);
    }
    return (
      <>
        {state.score !== null && best !== null && (
          <>
            <table>
              <caption className="hidden">Evenings until the town came together</caption>
              <tbody>
                {rows.map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              {noteFor({
                links,
                evenings: count,
                tries,
                best,
                single,
                quickest: evenings(simulate(joinedWorld(town, state.visitor as Opinion, QUICKEST_FOUND))),
                dinner: clock(runs.challenge.limits[0] as Opinion),
              })}
            </p>
          </>
        )}
        <button type="button" className="main" onClick={() => dispatch({ type: "RETRY" })}>
          Change friendships and try again
        </button>
        <button type="button" onClick={() => dispatch({ type: "NEXT_ACT" })}>
          Next: a more stubborn town
        </button>
      </>
    );
  }

  const go = () => {
    if (links.length === 0) notify("Add a friendship first. With none, the streets never meet.");
    else if (tries === 0) dispatch({ type: "READY" });
    else start();
  };
  return (
    <FriendshipEditor {...props}>
      <button type="button" className="main" onClick={go}>
        {tries === 0 ? "Ready" : "Watch"}
      </button>
    </FriendshipEditor>
  );
}

const SHARE_NOTE = "The number is how stubborn that person is.";

const PROBLEMS: Record<Problem, string> = {
  missing: "Choose one person on each street.",
  duplicate: "They’re already friends.",
  full: "That’s all five. Remove one to add another.",
};

/** Two menus and a numbered list. Tapping the picture fills in the same menus. */
function FriendshipEditor(props: PartProps & { stubbornness?: readonly number[]; children?: ReactNode }) {
  const { state, dispatch, notify, notice, knows, stubbornness, children } = props;
  const { links, early, late, best, act } = state;
  const list = useRef<HTMLOListElement>(null);
  const firstMenu = useRef<HTMLSelectElement>(null);
  const removed = useRef<number | null>(null);

  // The button just pressed is gone, so the keyboard moves to the next one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the list changes
  useEffect(() => {
    if (removed.current === null) return;
    const buttons = list.current?.querySelectorAll("button") ?? [];
    (buttons[Math.min(removed.current, buttons.length - 1)] ?? firstMenu.current)?.focus();
    removed.current = null;
  }, [links]);

  const add = (event: FormEvent) => {
    event.preventDefault();
    const problem = addProblem(links, early, late);
    const link = linkOf(state);
    if (problem || !link) return notify(PROBLEMS[problem ?? "missing"]);
    dispatch({ type: "ADD" });
    notify(`${bothNames(link, you(state))} are friends. ${links.length + 1} of ${MOST_FRIENDSHIPS}.`);
  };
  const remove = (index: number) => {
    removed.current = index;
    dispatch({ type: "REMOVE", index });
    const link = links[index];
    if (link) notify(`Removed ${bothNames(link, you(state))}. ${links.length - 1} of ${MOST_FRIENDSHIPS}.`);
  };
  const clear = () => {
    removed.current = 0;
    dispatch({ type: "CLEAR" });
    const kept = act === "challenge" && best !== null ? ` Your best is still ${best}.` : "";
    notify(`All friendships cleared.${kept}`);
  };

  return (
    <>
      <form onSubmit={add}>
        <PersonMenus
          state={state}
          dispatch={dispatch}
          knows={knows}
          stubbornness={stubbornness}
          firstMenu={firstMenu}
        />
        <p className="small">{stubbornness ? SHARE_NOTE : KNOWS_NOTE}</p>
        {/* Announced by the status line, so hidden here to avoid reading it twice. */}
        <p className="notice" aria-hidden="true">
          {notice}
        </p>
        <div className="pair">
          <button type="submit">Add friendship</button>
          {children}
        </div>
      </form>
      <h2 className="count">
        {links.length} of {MOST_FRIENDSHIPS} friendships
      </h2>
      {links.length > 0 && (
        <>
          <ol ref={list} className="links">
            {links.map((link, index) => (
              <li key={link.join("-")}>
                <span className="disc" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="names">{bothNames(link, you(state))}</span>
                <button
                  type="button"
                  className="link"
                  aria-label={`Remove ${bothNames(link, you(state))}`}
                  onClick={() => remove(index)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ol>
          <button type="button" onClick={clear}>
            Clear all
          </button>
        </>
      )}
    </>
  );
}

/** One native menu for each street. */
export function PersonMenus(props: {
  state: State;
  dispatch: Dispatch<Action>;
  knows: readonly number[];
  required?: boolean;
  stubbornness?: readonly number[] | undefined;
  firstMenu?: RefObject<HTMLSelectElement | null>;
}) {
  const { state, dispatch, knows, required = false, stubbornness, firstMenu } = props;
  const label = (id: PersonId) => {
    const share = stubbornness?.[id];
    const name = personLabel(id, you(state));
    // Short enough to read whole in a menu on a small phone. A note under the menus explains the number.
    return share === undefined ? `${name}, knows ${knows[id]}` : `${name}, ${percent(share)}`;
  };
  return (["early", "late"] as const).map((street) => (
    <label key={street} className="menu">
      <span>{street === "early" ? "Early Street" : "Late Street"}</span>
      <select
        ref={street === "early" ? firstMenu : undefined}
        required={required}
        value={state[street] ?? ""}
        onChange={({ target }) =>
          dispatch({ type: "PICK", street, id: target.value === "" ? null : Number(target.value) })
        }
      >
        <option value="">Choose a person</option>
        {streetInOrder(street === "early" ? 0 : STREET).map((id) => (
          <option key={id} value={id}>
            {label(id)}
          </option>
        ))}
      </select>
    </label>
  ));
}

/** Part 6. */
export function stubbornWords(state: State, runs: Runs, frame: Frame, evening: number): Words {
  const { outcome, limits, frames } = runs.stubborn;
  const range = (times: Frame) => [clock(Math.min(...times)), clock(Math.max(...times))] as const;
  if (state.phase === "running" || state.phase === "paused") {
    return {
      title: `Evening ${evening}`,
      lead: <p>Still negotiating, {minutesBetween(frame)} minutes apart.</p>,
      picture: "People moving up and down as they change their minds.",
      result: "",
    };
  }
  if (state.phase === "revealed") {
    const count = eveningsIn(runs.stubborn);
    const [first, last] = range(limits);
    if (outcome === "agreed") {
      const title = `One dinner, around ${clock((Math.min(...limits) + Math.max(...limits)) / 2)}.`;
      return {
        title,
        lead: <p>It took {count} evenings.</p>,
        picture: "All 40 people seated at one long table.",
        result: `${title} It took ${count} evenings.`,
      };
    }
    if (outcome === "limit") {
      const title = `Still moving after ${count.toLocaleString("en")} evenings.`;
      const line = `They’re ${minutesBetween(frame)} minutes apart, and we stopped counting there. They haven’t agreed, and we can’t yet say they’ve settled.`;
      return {
        title,
        lead: <p>{line}</p>,
        picture: "People standing at different times.",
        result: `${title} ${line}`,
      };
    }
    if (streetsAgree(limits)) {
      const title = "Two dinners.";
      const line = `Early Street eats at about ${range(limits.slice(0, STREET))[0]}. Late Street eats at about ${range(limits.slice(STREET))[0]}.`;
      return { title, lead: <p>{line}</p>, picture: `Two tables. ${line}`, result: `${title} ${line}` };
    }
    const title = "They settled. They didn’t agree.";
    const line = `After ${count} evenings, dinner still ranges from ${first} to ${last}.`;
    return {
      title,
      lead: <p>{line}</p>,
      picture: `40 people standing at different times, from ${first} to ${last}. Thin lines show how far each person came from their first choice.`,
      result: `${title} ${line} That is ${minutesBetween(limits)} minutes apart.`,
    };
  }
  const [first, last] = range(frames[0] as Frame);
  return {
    title: "What if nobody wants to compromise?",
    lead: <p>Everyone is back at their first choice. Stubborn people keep returning to theirs.</p>,
    picture: `40 people at their first choices, from ${first} to ${last}. The fuller the shape, the more stubborn the person. ${linksInWords(state)}`,
    result: "",
  };
}

export function Stubborn(props: PartProps & { stubbornness: readonly number[] }) {
  const { state, runs, start, dispatch, notify, stubbornness } = props;
  const { phase, stubborn, links } = state;
  const { outcome, limits } = runs.stubborn;
  const own = you(state);
  const revealed = phase === "revealed";
  const visitor = state.visitor as Opinion;

  const slide = (value: number) => {
    if (revealed) notify("Everyone is back at their first choice.");
    dispatch({ type: "SET_STUBBORN", stubborn: value });
  };
  const why =
    outcome === "limit"
      ? null
      : outcome === "agreed"
        ? stubborn === 0
          ? "At 0%, nobody holds on to a first choice. This is the rule from the earlier parts. The count can differ from your tries there, because here everyone starts from their first choice."
          : "So little stubbornness that everyone still ends within five minutes."
        : links.length === 0
          ? "No friendship crosses the road, so the streets can’t affect each other."
          : "Everyone is connected, directly or through others. But stubborn people keep returning to their first choice, so the gap never closes.";

  return (
    <>
      <label className="slider">
        <span>
          Most stubborn person <span>{stubborn}%</span>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={stubborn}
          aria-valuetext={`${stubborn}%`}
          onChange={({ target }) => slide(Number(target.value))}
        />
      </label>
      <Legend />
      {!revealed && (
        <p className="small">
          Everyone else is somewhere between 0% and that. You’re {percent(stubbornness[own] as number)}{" "}
          stubborn. The slider changes how stubborn people are, never who.
        </p>
      )}
      {revealed && (
        <div className="found">
          {why && <p>{why}</p>}
          <p className="strong">
            You’re {percent(stubbornness[own] as number)} stubborn. You wanted {clock(visitor)}
            {outcome === "limit" ? "." : ` and settled at ${clock(limits[own] as Opinion)}.`}
          </p>
          {outcome === "settled" && (
            <p className="small">
              Everyone is now within half a minute of the time they’re heading for, and will stay that close.
            </p>
          )}
        </div>
      )}
      {revealed ? (
        <>
          <button type="button" className="main" onClick={() => dispatch({ type: "RETRY" })}>
            Change something and try again
          </button>
          <button type="button" onClick={() => dispatch({ type: "NEXT_ACT" })}>
            Finish
          </button>
        </>
      ) : (
        <button type="button" className="main" onClick={() => start()}>
          Watch
        </button>
      )}
      <details>
        <summary>{revealed ? "Look someone up" : "Look someone up, or change friendships"}</summary>
        {revealed ? (
          <>
            <PersonMenus state={state} dispatch={dispatch} knows={props.knows} stubbornness={stubbornness} />
            <p className="small">{SHARE_NOTE}</p>
          </>
        ) : (
          <FriendshipEditor {...props} />
        )}
        <p className="small">
          The most stubborn of all is {personLabel(RELATIVE_STUBBORNNESS.indexOf(1), own)}. Tap anyone in the
          picture to see their name and number.
        </p>
      </details>
    </>
  );
}
