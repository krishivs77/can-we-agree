import { type Dispatch, type FormEvent, type ReactNode, useEffect, useMemo, useReducer, useRef } from "react";
import {
  clock,
  friendsTitle,
  GUESSES,
  HOW_IT_WORKS,
  homeLine,
  LIMITS,
  minutesApart,
  oliveLine,
  personalLine,
  personLabel,
  stillMovingLine,
  streetLine,
  WITHIN_FIVE,
  WITHIN_FIVE_STREETS,
} from "./copy";
import { evenings, neighbours, simulate } from "./engine/simulate";
import {
  buildTown,
  crowdWorld,
  joinedWorld,
  oliveWorld,
  PEOPLE,
  STREET,
  streetsWorld,
  visitorSeat,
} from "./engine/town";
import type { Frame, Opinion, PersonId, Run } from "./engine/types";
import { ACTS, type Act, type Action, initialState, linkOf, reducer, type State } from "./flow";
import { streetInOrder } from "./layout";
import { chooseFrames, frameTime, skipsEvenings } from "./playback";
import { Stage } from "./Stage";
import { type Runs, sceneOf } from "./scene";
import { usePlayback, useReducedMotion } from "./usePlayback";

const TOWN = buildTown();
const KNOWS = neighbours(PEOPLE, TOWN.streetLinks).map((friends) => friends.length);
const HALF_HOURS = Array.from({ length: 11 }, (_, k) => k / 10);

function runOf(act: Act, runs: Runs): Run | null {
  if (act === "opening") return null;
  return act === "closing" ? runs.olive : runs[act];
}

export function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const reduced = useReducedMotion();
  const { act, phase, visitor, step } = state;
  const { early, late } = state;

  const runs: Runs = useMemo(() => {
    const time = visitor ?? 0.5;
    const link = linkOf({ early, late });
    return {
      crowd: simulate(crowdWorld(TOWN, time)),
      streets: simulate(streetsWorld(TOWN, time)),
      friendship: link && simulate(joinedWorld(TOWN, time, [link])),
      olive: simulate(oliveWorld(TOWN, time)),
    };
  }, [visitor, early, late]);

  const run = runOf(act, runs);
  const shown = useMemo(() => chooseFrames(run ? evenings(run) : 0), [run]);
  const evening = shown[act === "closing" ? shown.length - 1 : step] ?? 0;
  const frame = (run?.frames[evening] ?? TOWN.groupStart) as Frame;
  const pace = frameTime(shown);
  usePlayback(state, pace, dispatch);

  const heading = useRef<HTMLHeadingElement>(null);
  const pause = useRef<HTMLButtonElement>(null);
  const before = useRef({ act, phase });
  useEffect(() => {
    const last = before.current;
    before.current = { act, phase };
    if (last.act === act && last.phase === phase) return;
    const started = last.phase === "setup" && phase === "running";
    if (last.act !== act || started) window.scrollTo(0, 0);
    if (started) pause.current?.focus({ preventScroll: true });
    // The button just pressed may be gone. Never leave the keyboard with nowhere to be.
    else if (last.act !== act || document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [act, phase]);

  const dialog = useRef<HTMLDialogElement>(null);
  const howHeading = useRef<HTMLHeadingElement>(null);
  const openHow = () => {
    dispatch({ type: "PAUSE" });
    dialog.current?.showModal();
    // Otherwise the browser focuses Close and opens the page at its end.
    howHeading.current?.focus();
  };
  const start = (event?: FormEvent) => {
    event?.preventDefault();
    dispatch({ type: "START", lastStep: shown.length - 1, skip: reduced });
  };

  const moving = phase === "running" || phase === "paused";
  const words = wordsFor(state, runs, frame, evening);
  const skipping = skipsEvenings(shown);

  return (
    <>
      <main className={act}>
        <header>
          <p className="bar">
            <span>Can we agree?</span>
            {act !== "opening" && act !== "closing" && (
              <span className="part">Part {ACTS.indexOf(act)} of 4</span>
            )}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {words.title}
          </h1>
          {words.lead}
        </header>

        <Stage
          scene={sceneOf(state, runs, frame, reduced)}
          dense={act === "opening"}
          label={words.picture}
          pace={phase === "running" ? (step === 0 ? 250 : pace) : phase === "revealed" ? 450 : 300}
          wait={phase === "revealed" && !reduced ? 450 : 0}
          onPick={
            phase === "choose"
              ? (id) => dispatch({ type: "PICK", street: id < STREET ? "early" : "late", id })
              : null
          }
        >
          {act === "opening" && (
            <div className="times">
              {HALF_HOURS.map((time) => (
                <button
                  key={time}
                  type="button"
                  onClick={() => dispatch({ type: "CHOOSE_TIME", visitor: time })}
                >
                  <span>{clock(time)}</span>
                </button>
              ))}
            </div>
          )}
        </Stage>

        <div className="below">
          {moving ? (
            <>
              {skipping && <p className="small">Showing some evenings, not all of them.</p>}
              <div className="pair">
                <button
                  ref={pause}
                  type="button"
                  onClick={() => dispatch({ type: phase === "running" ? "PAUSE" : "RESUME" })}
                >
                  {phase === "running" ? "Pause" : "Continue"}
                </button>
                <button type="button" onClick={() => dispatch({ type: "SKIP" })}>
                  Skip to end
                </button>
              </div>
            </>
          ) : (
            <Below
              state={state}
              runs={runs}
              start={start}
              dispatch={dispatch}
              openHow={openHow}
              reduced={reduced}
            />
          )}
          <footer>
            <span>Labs by Krishiv Shah</span>
            {act !== "closing" && (
              <button type="button" className="link" onClick={openHow}>
                How this works
              </button>
            )}
          </footer>
        </div>
        <p role="status" className="hidden">
          {phase === "running"
            ? "Watching."
            : phase === "paused"
              ? `Paused at evening ${evening}.`
              : words.result}
        </p>
      </main>

      <dialog ref={dialog} aria-labelledby="how">
        <h2 id="how" ref={howHeading} tabIndex={-1}>
          How this works
        </h2>
        {HOW_IT_WORKS.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <button type="button" className="main" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </dialog>
    </>
  );
}

interface Words {
  title: string;
  lead: ReactNode;
  /** Describes the picture to people who cannot see it. */
  picture: string;
  /** Announced once, when a result appears. */
  result: string;
}

const limitFor = (run: Run, id: PersonId) => run.limits[id] as Opinion;

function wordsFor(state: State, runs: Runs, frame: Frame, evening: number): Words {
  const { act, phase } = state;
  if (act === "opening") {
    return {
      title: "What time is dinner?",
      lead: (
        <>
          <p>39 people are hungry.</p>
          <p className="strong">Tap the time you’d eat.</p>
        </>
      ),
      picture:
        "Forty people on an evening from 5 to 10 pm. Their dinner times are spread across all five hours.",
      result: "",
    };
  }
  if (act === "closing") {
    return {
      title: "So, can we agree?",
      lead: <p>They did, three ways.</p>,
      picture: "One long table at 5:00.",
      result: "",
    };
  }

  const visitor = state.visitor as Opinion;
  const run = runs[act];
  const link = linkOf(state);
  const seat = act === "crowd" || act === "olive" ? 0 : visitorSeat(visitor);
  const earlyTime = clock(limitFor(runs.streets, 0));
  const lateTime = clock(limitFor(runs.streets, STREET));

  if (phase === "running" || phase === "paused") {
    return {
      title: `Evening ${evening}`,
      lead:
        act === "friendship" ? (
          <p>The streets are still {minutesApart(frame)} minutes apart.</p>
        ) : (
          <p>
            You said {clock(visitor)}. You’re at {clock(frame[seat] as Opinion)}.
          </p>
        ),
      picture: "People moving up and down as they change their minds.",
      result: "",
    };
  }

  if (phase === "revealed" && run) {
    const count = evenings(run);
    if (run.outcome === "stillMoving") {
      const line = stillMovingLine(frame);
      const title = `Still moving after ${count.toLocaleString("en")} evenings.`;
      return {
        title,
        lead: <p>{line}</p>,
        picture: "People standing at different times.",
        result: `${title} ${line}`,
      };
    }
    const time = clock(limitFor(run, 0));
    const took = <p>It took {count} evenings.</p>;
    switch (act) {
      case "crowd":
        return {
          title: `One dinner, at ${time}.`,
          lead: took,
          picture: `All 40 people seated at one long table at ${time}.`,
          result: `All 40 people now eat at about ${time}. Before, they ranged from 5:00 to 10:00. It took ${count} evenings.`,
        };
      case "streets":
        return {
          title: "Each street agreed. The town didn’t.",
          lead: null,
          picture: `Two tables, with a road between them. Early Street sits at ${earlyTime} and Late Street at ${lateTime}.`,
          result: `Early Street eats at about ${earlyTime}. Late Street eats at about ${lateTime}. Nobody is linked across the road.`,
        };
      case "friendship":
        return {
          title: `One dinner, at ${time}.`,
          lead: (
            <p>
              It took {count} evenings{count >= 400 ? ": well over a year" : ""}.
            </p>
          ),
          picture: `All 40 people seated at one long table at ${time}. Dashed outlines show the old tables, at ${earlyTime} and ${lateTime}.`,
          result: `All 40 people now eat at about ${time}. Before, Early Street ate at ${earlyTime} and Late Street at ${lateTime}. It took ${count} evenings.`,
        };
      case "olive":
        return {
          title: "Dinner is at five.",
          lead: took,
          picture: "All 40 people seated at one long table at 5:00, Olive’s time.",
          result: `All 40 people now eat at about 5:00, Olive’s time. It took ${count} evenings.`,
        };
    }
  }

  switch (act) {
    case "crowd":
      return {
        title: `You said ${clock(visitor)}.`,
        lead: <p>Now everyone starts talking.</p>,
        picture: `Forty people standing at the times they want to eat, from 5:00 to 10:00. You are at ${clock(visitor)}.`,
        result: "",
      };
    case "streets":
      return {
        title: "Two streets, one road.",
        lead: <p>A new crowd. People talk only on their own side.</p>,
        picture: `Two streets with a road between them. Early Street wants dinner between 5:00 and 7:30, and Late Street between 7:30 and 10:00. You are at ${clock(visitor)}.`,
        result: "",
      };
    case "friendship": {
      const tables = `Early Street’s table is at ${earlyTime} and Late Street’s is at ${lateTime}.`;
      if (phase === "choose" || !link) {
        return {
          title: "Make one friendship.",
          lead: <p>Pick one person on each street. Tap the picture or use the menus.</p>,
          picture: tables,
          result: "",
        };
      }
      const title = friendsTitle(link, seat);
      return { title, lead: null, picture: `${tables} One line crosses the road.`, result: "" };
    }
    case "olive":
      return {
        title: "Olive eats at five.",
        lead: <p>Everyone else talks and listens. Olive only talks.</p>,
        picture: `Forty people standing at the times they want to eat. Olive is at 5:00. You are at ${clock(visitor)}.`,
        result: "",
      };
  }
}

interface BelowProps {
  state: State;
  runs: Runs;
  reduced: boolean;
  start: (event?: FormEvent) => void;
  dispatch: Dispatch<Action>;
  openHow: () => void;
}

/** The words and controls under the picture whenever nobody is moving. */
function Below({ state, runs, reduced, start, dispatch, openHow }: BelowProps) {
  const { act, phase, guess } = state;
  if (act === "opening") return null;
  const visitor = state.visitor as Opinion;

  if (act === "closing") return <Closing runs={runs} dispatch={dispatch} openHow={openHow} />;

  if (phase === "revealed") {
    const run = runs[act];
    if (!run) return null;
    const own = limitFor(run, act === "crowd" || act === "olive" ? 0 : visitorSeat(visitor));
    const next = {
      crowd: "Next: two streets",
      streets: "Connect two people",
      friendship: "Next: Olive, who won’t budge",
      olive: "Finish",
    }[act];
    const settled = run.outcome !== "stillMoving";
    const personal = act === "streets" ? streetLine : act === "olive" ? oliveLine : personalLine;
    return (
      <>
        {reduced && <p className="small">Showing the start and the end.</p>}
        {settled && act === "streets" && <p>Nobody talks across the road.</p>}
        {settled && act !== "streets" && guess !== null && <p>{GUESSES[act].replies[guess]}</p>}
        {settled && <p className="strong">{personal(visitor, own)}</p>}
        {settled && <p className="small">{act === "streets" ? WITHIN_FIVE_STREETS : WITHIN_FIVE}</p>}
        <button type="button" className="main" onClick={() => dispatch({ type: "NEXT_ACT" })}>
          {next}
        </button>
      </>
    );
  }

  if (act === "streets") {
    return (
      <>
        <p className="strong">{homeLine(visitor)}</p>
        <button type="button" className="main" onClick={() => start()}>
          Watch
        </button>
      </>
    );
  }

  if (phase === "choose") {
    const you = visitorSeat(visitor);
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          dispatch({ type: "MAKE_FRIENDS" });
        }}
      >
        {(["early", "late"] as const).map((street) => (
          <label key={street} className="menu">
            <span>{street === "early" ? "Early Street" : "Late Street"}</span>
            <select
              required
              value={state[street] ?? ""}
              onChange={({ target }) =>
                dispatch({ type: "PICK", street, id: target.value === "" ? null : Number(target.value) })
              }
            >
              <option value="">Choose a person</option>
              {streetInOrder(street === "early" ? 0 : STREET).map((id) => (
                <option key={id} value={id}>
                  {personLabel(id, you)}, knows {KNOWS[id]}
                </option>
              ))}
            </select>
          </label>
        ))}
        <p className="small">“Knows 5” means 5 neighbours to talk to.</p>
        <button type="submit" className="main">
          Make them friends
        </button>
      </form>
    );
  }

  const { question, options } = GUESSES[act];
  return (
    <form onSubmit={start}>
      <fieldset>
        <legend>{question}</legend>
        {options.map((option, index) => (
          <label key={option} className="guess">
            <input
              type="radio"
              name="guess"
              required
              checked={guess === index}
              onChange={() => dispatch({ type: "GUESS", guess: index })}
            />
            <span>{option}</span>
          </label>
        ))}
      </fieldset>
      <button type="submit" className="main">
        Watch
      </button>
      {act === "crowd" && (
        <button type="button" onClick={() => dispatch({ type: "CHANGE_TIME" })}>
          Change my time
        </button>
      )}
      {act === "friendship" && (
        <button type="button" onClick={() => dispatch({ type: "CHANGE_FRIENDS" })}>
          Choose other people
        </button>
      )}
    </form>
  );
}

function Closing({ runs, dispatch, openHow }: Pick<BelowProps, "runs" | "dispatch" | "openHow">) {
  const ways: [string, Run | null][] = [
    ["Everyone talked.", runs.crowd],
    ["A friendship crossed the road.", runs.friendship],
    ["Olive never moved.", runs.olive],
  ];
  return (
    <>
      <dl>
        {ways.map(
          ([way, run]) =>
            run && (
              <div key={way}>
                <dt>{way}</dt>
                <dd>
                  {evenings(run)} evenings, dinner at {clock(limitFor(run, 0))}.
                </dd>
              </div>
            ),
        )}
      </dl>
      <p>Each time, everyone sat down together. The table alone doesn’t tell you which way it happened.</p>
      <p className="small">{LIMITS}</p>
      <button type="button" className="main" onClick={openHow}>
        How this works
      </button>
      <button type="button" onClick={() => dispatch({ type: "START_OVER" })}>
        Start again
      </button>
    </>
  );
}
