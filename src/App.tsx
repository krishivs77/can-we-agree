import { type FormEvent, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  CHALLENGE_GUESSES,
  clock,
  friendsTitle,
  GUESSES,
  HOW_IT_WORKS,
  homeLine,
  KNOWS_NOTE,
  LIMITS,
  minutesApart,
  oliveLine,
  personalLine,
  stillMovingLine,
  streetLine,
  WITHIN_FIVE,
  WITHIN_FIVE_STREETS,
} from "./copy";
import { evenings, neighbours, simulate } from "./engine/simulate";
import { eveningsIn, simulateStubborn, stubbornnessFor, stubbornWorld } from "./engine/stubborn";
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
import { ACTS, type Act, initialState, reducer, type State } from "./flow";
import { chooseFrames, frameTime, skipsEvenings } from "./playback";
import { Stage } from "./Stage";
import { type Runs, sceneOf } from "./scene";
import { usePlayback, useReducedMotion } from "./usePlayback";
import {
  Challenge,
  challengeWords,
  type PartProps,
  PersonMenus,
  Stubborn,
  stubbornWords,
  type Words,
} from "./YourTurn";

const TOWN = buildTown();
const KNOWS = neighbours(PEOPLE, TOWN.streetLinks).map((friends) => friends.length);
const HALF_HOURS = Array.from({ length: 11 }, (_, k) => k / 10);

type AnyRun = { readonly frames: readonly Frame[] };

function runOf(act: Act, runs: Runs): AnyRun | null {
  if (act === "opening") return null;
  return act === "closing" ? runs.olive : runs[act];
}

/** Each run changes only when something it depends on does. */
function useRuns({ visitor, friendship, links, stubborn }: State): Runs {
  const time = visitor ?? 0.5;
  const fixed = useMemo(
    () => ({
      crowd: simulate(crowdWorld(TOWN, time)),
      streets: simulate(streetsWorld(TOWN, time)),
      olive: simulate(oliveWorld(TOWN, time)),
    }),
    [time],
  );
  const single = useMemo(
    () => friendship && simulate(joinedWorld(TOWN, time, [friendship])),
    [time, friendship],
  );
  const challenge = useMemo(
    () => (links.length > 0 ? simulate(joinedWorld(TOWN, time, links)) : null),
    [time, links],
  );
  const held = useMemo(
    () => simulateStubborn(stubbornWorld(TOWN, time, links, stubborn / 100)),
    [time, links, stubborn],
  );
  return { ...fixed, friendship: single, challenge, stubborn: held };
}

export function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [notice, setNotice] = useState("");
  const reduced = useReducedMotion();
  const { act, phase, step } = state;
  const runs = useRuns(state);

  const run = runOf(act, runs);
  const shown = useMemo(() => chooseFrames(run ? eveningsIn(run) : 0), [run]);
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
    const started = phase === "running" && last.phase !== "paused";
    // Setting up again starts at the top, except when the slider itself did it.
    const again = last.phase === "revealed" && phase === "choose" && document.activeElement === document.body;
    if (last.act !== act || started || again) window.scrollTo(0, 0);
    if (last.act !== act || started) setNotice("");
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
    // A try that reaches the limit has no score.
    const score =
      act === "challenge" && runs.challenge?.outcome === "agreed" ? evenings(runs.challenge) : null;
    dispatch({ type: "START", lastStep: shown.length - 1, skip: reduced, score });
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
              <span className="part">Part {ACTS.indexOf(act)} of 6</span>
            )}
          </p>
          <h1 ref={heading} tabIndex={-1} className={words.title.length > 26 ? "long" : undefined}>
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
            phase === "choose" || (act === "stubborn" && phase === "revealed")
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
              knows={KNOWS}
              notice={notice}
              notify={setNotice}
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
              : words.result || notice}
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
  if (act === "challenge") return challengeWords(state, runs, frame, evening);
  if (act === "stubborn") return stubbornWords(state, runs, frame, evening);
  if (act === "closing") {
    const held = runs.stubborn.outcome === "settled";
    return {
      title: "So, can we agree?",
      lead: <p>They did, three ways.{held && " And once, they didn’t."}</p>,
      picture: "One long table at 5:00.",
      result: "",
    };
  }

  const visitor = state.visitor as Opinion;
  const run = runs[act];
  const link = state.friendship;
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

interface BelowProps extends PartProps {
  reduced: boolean;
  openHow: () => void;
}

/** The words and controls under the picture whenever nobody is moving. */
function Below(props: BelowProps) {
  const { state, runs, reduced, start, dispatch, openHow } = props;
  const { act, phase, guess } = state;
  if (act === "opening") return null;
  const visitor = state.visitor as Opinion;

  if (act === "closing") return <Closing state={state} runs={runs} dispatch={dispatch} openHow={openHow} />;

  const bothShown = phase === "revealed" && reduced && (
    <p className="small">Showing the start and the end.</p>
  );

  if (act === "stubborn") {
    return (
      <>
        {bothShown}
        <Stubborn {...props} stubbornness={stubbornnessFor(state.stubborn / 100)} />
      </>
    );
  }
  if (act === "challenge" && phase !== "setup") {
    return (
      <>
        {bothShown}
        <Challenge {...props} town={TOWN} />
      </>
    );
  }

  if (phase === "revealed" && act !== "challenge") {
    const run = runs[act];
    if (!run) return null;
    const own = limitFor(run, act === "crowd" || act === "olive" ? 0 : visitorSeat(visitor));
    const next = {
      crowd: "Next: two streets",
      streets: "Connect two people",
      friendship: "Next: Olive, who won’t budge",
      olive: "Next: your turn",
    }[act];
    const settled = run.outcome !== "stillMoving";
    const personal = act === "streets" ? streetLine : act === "olive" ? oliveLine : personalLine;
    return (
      <>
        {bothShown}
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
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          dispatch({ type: "MAKE_FRIENDS" });
        }}
      >
        <PersonMenus state={state} dispatch={dispatch} knows={KNOWS} required />
        <p className="small">{KNOWS_NOTE}</p>
        <button type="submit" className="main">
          Make them friends
        </button>
      </form>
    );
  }

  const { question, options } = act === "challenge" ? CHALLENGE_GUESSES : GUESSES[act];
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
      {(act === "friendship" || act === "challenge") && (
        <button type="button" onClick={() => dispatch({ type: "CHANGE_FRIENDS" })}>
          {act === "friendship" ? "Choose other people" : "Change friendships"}
        </button>
      )}
    </form>
  );
}

function Closing({
  state,
  runs,
  dispatch,
  openHow,
}: Pick<BelowProps, "state" | "runs" | "dispatch" | "openHow">) {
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
        {runs.stubborn.outcome === "settled" && (
          <div>
            <dt>People held on to their first choice.</dt>
            <dd>
              {eveningsIn(runs.stubborn)} evenings, with the most stubborn at {state.stubborn}%. Dinner still
              ranged from {clock(Math.min(...runs.stubborn.limits))} to{" "}
              {clock(Math.max(...runs.stubborn.limits))}.
            </dd>
          </div>
        )}
      </dl>
      <p>
        Each time they agreed, everyone sat down together. The table alone doesn’t tell you which way it
        happened.
      </p>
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
