import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { clock, percent } from "./copy";
import { OLIVE, PEOPLE, STREET } from "./engine/town";
import type { Opinion, PersonId } from "./engine/types";
import {
  boardHeight,
  freeSpot,
  type Geometry,
  geometryFor,
  nameOf,
  nearestPerson,
  roadX,
  seatOffset,
  tableSpan,
  xOf,
  yOf,
} from "./layout";
import type { Line, Scene, Table } from "./scene";

const BANDS = ["#F7C948", "#F0A06A", "#CF8A9C", "#6A5F9E", "#2B3270"];
const INK = "#14183D";
const WHITE = "#FFFFFF";

/** React sets these through the style object, which the security policy allows. */
const at = (x: number, y: number): CSSProperties => ({ transform: `translate(${x}px, ${y}px)` });

const isSeated = (scene: Scene) => !scene.leaving && scene.tables.length > 0;

function heightOf(g: Geometry, scene: Scene, id: PersonId): number {
  const table = isSeated(scene) ? scene.tables.find(({ ids }) => ids.includes(id)) : undefined;
  if (!table) return yOf(g, scene.times[id] as Opinion);
  return yOf(g, table.time) + seatOffset(g, id, scene.streets);
}

interface Props {
  scene: Scene;
  /** The opening, where each half hour is one button tall. */
  dense: boolean;
  label: string;
  /** How long each movement takes, in milliseconds. */
  pace: number;
  /** How long new tables wait for people to sit down first. */
  wait: number;
  onPick: ((id: PersonId) => void) | null;
  children?: ReactNode;
}

export function Stage({ scene, dense, label, pace, wait, onPick, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const g = geometryFor(size.width, size.height, dense);
  const style = { "--pace": `${pace}ms`, "--wait": `${wait}ms` } as CSSProperties;

  return (
    // The two menus do the same job, so this shortcut needs no keyboard equivalent of its own.
    // biome-ignore lint/a11y/noStaticElementInteractions: see above
    // biome-ignore lint/a11y/useKeyWithClickEvents: see above
    <div
      ref={box}
      className={`stage${dense ? " dense" : ""}${onPick ? " pickable" : ""}`}
      style={style}
      onClick={(event) => {
        if (!onPick) return;
        const edge = event.currentTarget.getBoundingClientRect();
        const [x, y] = [event.clientX - edge.left, event.clientY - edge.top];
        onPick(nearestPerson(g, x, y, (id) => heightOf(g, scene, id)));
      }}
    >
      {/* Hidden on a phone's closing screen, and briefly unmeasured while a page opens. */}
      {size.width > 200 && (
        <svg role="img" aria-label={label} width={g.width} height={g.height}>
          <Evening g={g} hours={!dense} />
          <Town key={scene.crowd} g={g} scene={scene} />
        </svg>
      )}
      {children}
    </div>
  );
}

function Evening({ g, hours }: { g: Geometry; hours: boolean }) {
  const font = g.scale > 1.2 ? 17 : 14;
  return (
    <g>
      {BANDS.map((colour, i) => {
        const top = i === 0 ? 0 : yOf(g, i / 5);
        const bottom = i === 4 ? g.height : yOf(g, (i + 1) / 5) + 0.5;
        return <rect key={colour} y={top} width={g.width} height={Math.max(0, bottom - top)} fill={colour} />;
      })}
      {hours &&
        [5, 6, 7, 8, 9, 10].map((hour, i) => (
          <text
            key={hour}
            x={g.scale > 1.2 ? 14 : 6}
            y={yOf(g, i / 5) + (i === 0 || i === 5 ? 5 : 4 + font)}
            fontSize={font}
            fill={i > 2 ? WHITE : INK}
          >
            {hour} pm
          </text>
        ))}
    </g>
  );
}

function Town({ g, scene }: { g: Geometry; scene: Scene }) {
  const { streets, tables, you } = scene;
  const seated = isSeated(scene);
  const x = (id: PersonId) => xOf(g, id, streets);
  const y = (id: PersonId) => heightOf(g, scene, id);
  // Drawn last, so that nobody covers them.
  const front = (id: PersonId) =>
    id === you ? 3 : scene.olive && id === OLIVE ? 2 : scene.picked.includes(id) ? 1 : 0;
  const people = Array.from({ length: PEOPLE }, (_, id) => id).filter((id) => you !== null || id !== 0);
  const soft = scene.leaving ? "soft gone" : "soft";

  return (
    <g className="town">
      {scene.road && <Road g={g} />}
      {scene.trailsFrom?.map((from, id) => {
        const top = yOf(g, from);
        return (
          <g
            // biome-ignore lint/suspicious/noArrayIndexKey: the index is the person
            key={id}
            className="moves trail"
            style={{ transform: `translate(${x(id)}px, ${top}px) scaleY(${y(id) - top})` }}
          >
            <rect x={-1.5 * g.scale} width={3 * g.scale} height={1} fill={WHITE} />
            <rect x={-0.6 * g.scale} width={1.2 * g.scale} height={1} fill={INK} />
          </g>
        );
      })}
      {scene.ghosts.map((table) => (
        <GhostBoard key={table.key} g={g} table={table} />
      ))}
      {scene.lines.length > 0 && (
        <g key={scene.ended ? "after" : "before"} className={soft} data-part="friendship">
          <Friendships g={g} scene={scene} y={y} />
        </g>
      )}
      {tables.map((table) => (
        <g key={table.key} className={soft} data-part="table">
          <Board g={g} table={table} streets={streets} />
        </g>
      ))}
      {[...people]
        .sort((a, b) => front(a) - front(b))
        .map((id) => (
          <g key={id} className="moves" style={at(x(id), y(id))} data-person={id}>
            <Figure
              radius={g.radius + (scene.picked.includes(id) && !scene.leaving ? 2.4 : 0)}
              stroke={g.scale > 1.2 ? 2.4 : 1.8}
              square={streets && id >= STREET}
              kind={id === you ? "you" : scene.olive && id === OLIVE ? "olive" : "other"}
              stubborn={scene.stubbornness?.[id] ?? 0}
            />
          </g>
        ))}
      {tables.map((table) => {
        const [left, right] = tableSpan(g, table.ids, streets);
        // Olive's block covers the middle of the board, so the time moves aside.
        const place = left + (right - left) * (scene.olive ? 0.25 : 0.5);
        const font = g.scale > 1.2 ? 20 : 15 * Math.min(g.scale, 1.07);
        return (
          <text
            key={table.key}
            className={soft}
            x={place}
            y={yOf(g, table.time) + font * 0.35}
            fontSize={font}
            fill={INK}
            textAnchor="middle"
          >
            {clock(table.time)}
          </text>
        );
      })}
      {scene.ghosts.map((table) => (
        <GhostLabel key={table.key} g={g} table={table} />
      ))}
      <Tags g={g} scene={scene} soft={soft} seated={seated} y={y} />
    </g>
  );
}

function Figure(props: {
  radius: number;
  stroke: number;
  square: boolean;
  kind: "you" | "olive" | "other";
  /** 0 to 1. Fills that share of the shape. */
  stubborn: number;
}) {
  const { stroke, square, kind } = props;
  if (kind === "olive") {
    const half = props.radius + 4.5;
    return (
      <>
        <rect
          x={-half}
          y={-half}
          width={2 * half}
          height={2 * half}
          fill={INK}
          stroke={WHITE}
          strokeWidth={1.5}
        />
        <circle r={props.radius} fill={WHITE} />
      </>
    );
  }
  const radius = props.radius + (kind === "you" ? 0.8 : 0);
  const paint = {
    fill: kind === "you" ? INK : WHITE,
    stroke: kind === "you" ? WHITE : INK,
    strokeWidth: stroke,
  };
  const half = radius * 0.9;
  // The area, not the width, follows the number. A white ring always remains, so nobody looks like you.
  const filled = kind === "other" ? Math.sqrt(props.stubborn) * (radius - stroke) : 0;
  return square ? (
    <>
      <rect x={-half} y={-half} width={2 * half} height={2 * half} {...paint} />
      {filled > 0 && (
        <rect x={-filled * 0.9} y={-filled * 0.9} width={filled * 1.8} height={filled * 1.8} fill={INK} />
      )}
    </>
  ) : (
    <>
      <circle r={radius} {...paint} />
      {filled > 0 && <circle r={filled} fill={INK} />}
    </>
  );
}

function Road({ g }: { g: Geometry }) {
  const d = `M${roadX(g)} 0V${g.height}`;
  return (
    <>
      <path d={d} stroke={INK} strokeWidth={5} />
      <path d={d} stroke={WHITE} strokeWidth={2} strokeDasharray="8 7" />
    </>
  );
}

function Board({ g, table, streets }: { g: Geometry; table: Table; streets: boolean }) {
  const [left, right] = tableSpan(g, table.ids, streets);
  const height = boardHeight(g);
  return (
    <rect
      x={left}
      y={yOf(g, table.time) - height / 2}
      width={right - left}
      height={height}
      rx={4}
      fill={WHITE}
      stroke={INK}
      strokeWidth={2}
    />
  );
}

function GhostBoard({ g, table }: { g: Geometry; table: Table }) {
  const [left, right] = tableSpan(g, table.ids, true);
  const height = boardHeight(g);
  return (
    <rect
      className="soft later"
      x={left + 3}
      y={yOf(g, table.time) - height / 2}
      width={right - left - 6}
      height={height}
      rx={4}
      fill="none"
      stroke={table.time > 0.6 ? WHITE : INK}
      strokeWidth={2}
      strokeDasharray="5 4"
    />
  );
}

function GhostLabel({ g, table }: { g: Geometry; table: Table }) {
  const [left, right] = tableSpan(g, table.ids, true);
  const height = boardHeight(g);
  const font = g.scale > 1.2 ? 17 : 14;
  const text = `was ${clock(table.time)}`;
  const width = textWidth(text, font) + 12;
  const start = table.time > 0.6 ? right - 8 - width : left + 8;
  const middle = yOf(g, table.time);
  return (
    <g className="soft later">
      <rect x={start} y={middle - height / 2 + 1} width={width} height={height - 2} rx={3} fill={WHITE} />
      <text x={start + width / 2} y={middle + font * 0.35} fontSize={font} fill={INK} textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

function Friendships({ g, scene, y }: { g: Geometry; scene: Scene; y: (id: PersonId) => number }) {
  const [first, second] = scene.tables;
  const reach = 24 * g.scale;
  const ends = ({ link: [a, b] }: Line) => [xOf(g, a, true), xOf(g, b, true)] as const;
  const width = (line: Line) => ends(line)[1] - ends(line)[0];
  // The widest arc is the highest, so arcs cross as little as possible.
  const byWidth = [...scene.lines].sort((a, b) => width(a) - width(b));

  const drawn = scene.lines.map((line) => {
    const [xa, xb] = ends(line);
    const [ya, yb] = [y(line.link[0]), y(line.link[1])];
    const place = (line.number ?? 1) - 1;
    if (line.kind === "arc" && first) {
      const top = yOf(g, first.time) - reach;
      const rise = line.number ? (16 + 17 * byWidth.indexOf(line)) * g.scale : 0.75 * reach;
      const control = top - (rise * 4) / 3;
      const d = `M${xa} ${ya}V${top}C${xa} ${control} ${xb} ${control} ${xb} ${top}V${yb}`;
      return { line, d, cx: (xa + xb) / 2, cy: top - rise };
    }
    if (first && second) {
      // Each number has its own height, so numbers never cover each other.
      const [from, to] = [yOf(g, first.time) + reach, yOf(g, second.time) - reach];
      const share = (place + 0.5) / 5;
      const d = `M${xa} ${ya}V${from}L${xb} ${to}V${yb}`;
      return { line, d, cx: xa + (xb - xa) * share, cy: from + (to - from) * share };
    }
    const share = 0.3 + place * 0.1;
    return { line, d: `M${xa} ${ya}L${xb} ${yb}`, cx: xa + (xb - xa) * share, cy: ya + (yb - ya) * share };
  });

  return (
    <>
      {drawn.map(({ line, d }) => (
        <g key={line.link.join("-")}>
          <path d={d} fill="none" stroke={WHITE} strokeWidth={6 * g.scale} />
          <path
            d={d}
            fill="none"
            stroke={INK}
            strokeWidth={3 * g.scale}
            strokeDasharray={line.kind === "choosing" ? "7 5" : undefined}
          />
        </g>
      ))}
      {drawn.map(
        ({ line, cx, cy }) =>
          line.number && (
            <g key={line.link.join("-")} data-number={line.number}>
              <circle cx={cx} cy={cy} r={7.6} fill={WHITE} stroke={INK} strokeWidth={1.8} />
              <text x={cx} y={cy + 4.3} fontSize={12} fill={INK} textAnchor="middle">
                {line.number}
              </text>
            </g>
          ),
      )}
    </>
  );
}

/** Close enough for a pill behind a short bold label. */
const textWidth = (text: string, font: number) => text.length * font * 0.54;

function Tags(props: {
  g: Geometry;
  scene: Scene;
  soft: string;
  seated: boolean;
  y: (id: PersonId) => number;
}) {
  const { g, scene, soft, seated, y } = props;
  const { streets, you, times } = scene;
  const font = g.scale > 1.2 ? 16 : 14;
  const height = g.scale > 1.2 ? 24 : 20;
  const x = (id: PersonId) => xOf(g, id, streets);
  const beyond = g.radius + 15 * g.scale;

  // Tags stay clear of the hour labels on the left.
  const inside = (px: number, width: number) =>
    Math.max(g.left - 4 + width / 2, Math.min(px, g.width - 3 - width / 2));

  const pill = (text: string, px: number, py: number, className: string, key = text) => {
    const width = textWidth(text, font) + 14;
    const cx = inside(px, width);
    return (
      <g key={key} className={className} style={at(cx, py)} data-tag={text}>
        <rect
          x={-width / 2}
          y={-height / 2}
          width={width}
          height={height}
          rx={height / 2}
          fill={INK}
          stroke={WHITE}
          strokeWidth={1.5}
        />
        <text y={font * 0.35} fontSize={font} fill={WHITE} textAnchor="middle">
          {text}
        </text>
      </g>
    );
  };

  const taken: [number, number, number][] = [];
  /** A free spot beside somebody standing, moved up or down when another tag is already there. */
  const reserve = (text: string, id: PersonId): [number, number] => {
    const width = textWidth(text, font) + 14;
    const [dx, dy] = freeSpot(g, id, times, streets, width / 2);
    const px = inside(x(id) + dx, width);
    const gap = height + 3;
    const free = [0, gap, -gap, 2 * gap, -2 * gap]
      .map((shift) => y(id) + dy + shift)
      .filter((py) => py > gap / 2 && py < g.height - gap / 2)
      .find((py) =>
        taken.every(([tx, ty, tw]) => Math.abs(tx - px) > (tw + width) / 2 || Math.abs(ty - py) >= gap),
      );
    const py = free ?? y(id) + dy;
    taken.push([px, py, width]);
    return [px, py];
  };

  /** Beside a seated person, on the outside of the table. Beside a moving one, away from the trail. */
  const besidePerson = (text: string, id: PersonId) => {
    if (seated) return pill(text, x(id), y(id) + Math.sign(seatOffset(g, id, streets)) * beyond, "moves");
    if (scene.trailsFrom || scene.leaving) {
      const from = scene.trailsFrom?.[id] ?? 0;
      const side = (times[id] as Opinion) > from ? 1 : -1;
      return pill(text, x(id), Math.max(12, y(id) + side * beyond), "moves");
    }
    const [px, py] = reserve(text, id);
    return pill(text, px, py, "moves");
  };

  const [early, late] = scene.tables;
  const edge = height / 2 + 4;
  const middleOf = (first: number) => g.left + g.pitch * (first + 10) + (first > 0 ? g.road : 0);
  const nameTag = (id: PersonId) => {
    // You already have a tag.
    if (id === you) return null;
    const share = scene.stubbornness?.[id];
    const text = share === undefined ? nameOf(id) : `${nameOf(id)}, ${percent(share)}`;
    const key = `named-${id}`;
    const table = !seated ? undefined : id < STREET ? early : (late ?? early);
    if (!table) {
      const [px, py] = reserve(text, id);
      return pill(text, px, py, soft, key);
    }
    // On your own street your tag is above the table, so a neighbour's goes below.
    const crowded = id < STREET && you !== null && you < STREET && Math.abs(x(id) - x(you)) < 70;
    const shift = id < STREET ? 0 : 36;
    const away = crowded ? g.radius * 2 + 28 * g.scale : -(g.radius * 2 + 26 * g.scale);
    return pill(text, x(id) + shift, yOf(g, table.time) + away, soft, key);
  };

  // Yours is placed first, so other names make way for it.
  const yours = you !== null && besidePerson("you", you);

  return (
    <>
      {scene.streetTags && (
        <g key={scene.streetTags}>
          {pill("Early Street", middleOf(0), scene.streetTags === "seated" ? edge : g.height - edge, soft)}
          {pill(
            "Late Street",
            middleOf(STREET),
            scene.streetTags === "seated" ? g.height - edge : edge,
            soft,
          )}
        </g>
      )}
      {scene.named.map(nameTag)}
      {scene.olive && besideOlive()}
      {yours}
    </>
  );

  function besideOlive() {
    if (seated) return pill("Olive", x(OLIVE), y(OLIVE) + beyond + 4, "moves");
    return pill("Olive", x(OLIVE) + g.radius + 4.5 + textWidth("Olive", font) / 2 + 13, y(OLIVE), "moves");
  }
}

/** The key to the fill, in the same shapes as the picture. */
export function Legend() {
  return (
    <ul className="legend">
      {[0, 0.25, 0.5, 1].map((share) => (
        <li key={share}>
          <svg aria-hidden="true" width="22" height="22" viewBox="-11 -11 22 22">
            <Figure radius={9} stroke={2} square={false} kind="other" stubborn={share} />
          </svg>
          {100 * share}%
        </li>
      ))}
    </ul>
  );
}
