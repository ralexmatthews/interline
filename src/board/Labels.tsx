import { useMemo, useRef } from "react";
import { totalsOf, plannedNights, type Plan } from "../app/plan.ts";
import type { Selection } from "../app/tokens.ts";
import {
  CITIES,
  HIGHWAYS,
  isCity,
  spotAt,
  type CityId,
  type HighwayId,
  type Point,
  type SpotId,
} from "../data/highwayMap.ts";
import { ownerOf, type GameState, type Night } from "../engine/index.ts";
import {
  ACCENT,
  INK,
  ownerColor,
  PAPER,
  playerColor,
  roadColor,
} from "../ui/colors.ts";
import { money, plural } from "../ui/describe.ts";
import { boxAround, crowd, type Rect, type Screen } from "./layout.ts";
import { useOverlay, type ToScreen } from "./overlay.tsx";
import { growth, PIXELS } from "./size.ts";

const FONT = `"Avenir Next", "Segoe UI", system-ui, sans-serif`;
/** Named first when there is not room for every city. */
const BIG = new Set(
  (
    "New York|Los Angeles|Chicago|Houston|Dallas|Phoenix|Philadelphia|Atlanta|" +
    "Miami|Denver|Seattle|San Francisco|Boston|Detroit|Minneapolis|" +
    "Kansas City|St. Louis|New Orleans|Salt Lake City|Washington"
  ).split("|"),
);
const RANKED = CITIES.toSorted(
  (a, b) =>
    Number(BIG.has(b)) - Number(BIG.has(a)) ||
    spotAt(b).highways.length - spotAt(a).highways.length,
);
/** Jobs are written by the cities from this many pixels per map unit. */
const JOBS_FROM = 1.75;
const CLEAR_FROM = 0.8;
/** Clear of the corner plates, in pixels. */
const TAG_ROOM = { top: 146, bottom: 160 };
/** Between two shields of one highway, in pixels. */
const SHIELDS_APART = 190;
/** A shield can go at every so many dots. */
const SHIELD_EVERY = 5;

/** Places along each highway for its shield, the middle ones first. */
const ANCHORS: ReadonlyMap<HighwayId, Point[]> = new Map(
  [...HIGHWAYS.values()].map(({ id, pieces }) => [
    id,
    pieces.flatMap((piece) => {
      const middle = Math.floor(piece.length / 2);
      return piece
        .map((spot, i) => ({ spot, off: Math.abs(i - middle) }))
        .filter(({ off }) => off % SHIELD_EVERY === 0)
        .toSorted((a, b) => a.off - b.off)
        .map(({ spot }) => spotAt(spot));
    }),
  ]),
);
const LONGEST_FIRST = [...HIGHWAYS.values()]
  .toSorted((a, b) => b.dots - a.dots)
  .map(({ id }) => id);

/** "I-76 West" is "I-76 W" on a shield. */
const onShield = (id: HighwayId): string =>
  id.replace(/(East|West)$/, (side) => side[0]!);

type Hit = { box: Rect; selection: Selection };
let hits: Hit[] = [];

/** What the label at this place on the screen stands for. */
export const labelAt = ({ x, y }: Point): Selection | null =>
  hits.find(
    ({ box }) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1,
  )?.selection ?? null;

const widths = new Map<string, number>();

function widthOf(brush: CanvasRenderingContext2D, font: string, text: string) {
  const key = `${font}|${text}`;
  let width = widths.get(key);
  if (width === undefined) {
    brush.font = font;
    width = brush.measureText(text).width;
    widths.set(key, width);
  }
  return width;
}

function pill(
  brush: CanvasRenderingContext2D,
  box: Rect,
  fill: string,
  edge: string,
) {
  brush.beginPath();
  brush.roundRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, 5);
  brush.fillStyle = fill;
  brush.fill();
  brush.lineWidth = 1.5;
  brush.strokeStyle = edge;
  brush.stroke();
}

type Line = { text: string; font: string; height: number; color: string };

/** The rest of what the overlay shows, worked out once per change. */
type Scene = {
  game: GameState;
  seat: number;
  selection: Selection | null;
  plan: Plan;
};

function draw(
  brush: CanvasRenderingContext2D,
  toScreen: ToScreen,
  screen: Screen,
  { game, seat, selection, plan }: Scene,
) {
  const player = game.players[seat]!;
  const mine = playerColor(player.id);
  const [a, b] = [toScreen({ x: 480, y: 300 }), toScreen({ x: 520, y: 300 })];
  const zoom = Math.abs(b.x - a.x) / 40;
  const radius = PIXELS.city * growth(zoom);
  const at = (id: SpotId) => toScreen(spotAt(id));
  const seen = ({ x, y }: Point, room = 60) =>
    x > -room &&
    y > -room &&
    x < screen.width + room &&
    y < screen.height + room;
  const room = crowd();
  hits = [];
  brush.textBaseline = "middle";
  brush.lineJoin = "round";

  /** Where a job goes, as the crow flies. The way there is up to the player. */
  const flight = (from: Point, to: Point, color: string) => {
    brush.beginPath();
    brush.moveTo(from.x, from.y);
    brush.lineTo(to.x, to.y);
    brush.setLineDash([2, 8]);
    brush.lineCap = "round";
    brush.lineWidth = 5;
    brush.strokeStyle = PAPER;
    brush.stroke();
    brush.lineWidth = 3;
    brush.strokeStyle = color;
    brush.stroke();
    brush.setLineDash([]);
  };
  const picked = selection?.kind === "spot" ? selection.spot : null;
  const offer = picked !== null && isCity(picked) ? game.jobs[picked]! : null;
  const target = player.job?.to ?? player.runTo;
  if (target && player.at) flight(at(player.at), at(target), mine);
  if (offer) flight(at(offer.from), at(offer.to), INK);

  const tag = (point: Point, text: string, fill: string, color: string) => {
    const font = `700 12px ${FONT}`;
    const width = widthOf(brush, font, text) + 14;
    // Kept on the screen, so it shows the way to a place that is not.
    const keep = (value: number, low: number, high: number) =>
      Math.max(low, Math.min(high, value));
    const box = boxAround(
      {
        x: keep(point.x, width / 2 + 6, screen.width - width / 2 - 6),
        y: keep(point.y - 26, TAG_ROOM.top, screen.height - TAG_ROOM.bottom),
      },
      width,
      21,
    );
    room.force(box);
    return () => {
      pill(brush, box, fill, PAPER);
      brush.font = font;
      brush.fillStyle = color;
      brush.textAlign = "center";
      brush.fillText(text, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2 + 1);
    };
  };
  /** Drawn last, over everything else. */
  const top: (() => void)[] = [];
  if (target) {
    const text = player.job ? `Deliver ${money(player.job.pay)}` : "Finish!";
    top.push(tag(at(target), text, mine, "#fff"));
  }
  if (offer && offer.to !== target)
    top.push(tag(at(offer.to), `Pays ${money(offer.pay)}`, INK, "#fff"));

  const nights = plannedNights(game, plan, seat);
  nights.forEach(({ spot, nights: ways }, i) => {
    const point = at(spot);
    if (!seen(point)) return;
    room.force(boxAround(point, 26, 26));
    room.force(boxAround({ x: point.x, y: point.y + 21 }, 40, 14));
    top.push(() => night(brush, point, i + 1, ways));
  });
  const last = plan.at(-1);
  if (last && last.spot !== target) {
    const dots = plural(plan.length, "dot");
    const day =
      seat === game.current ? ` · day ${totalsOf(game, plan).arrives}` : "";
    top.push(tag(at(last.spot), dots + day, ACCENT, INK));
  }
  if (picked !== null) {
    const point = at(picked);
    top.push(() => {
      brush.beginPath();
      brush.arc(point.x, point.y, radius + 6, 0, 2 * Math.PI);
      brush.lineWidth = 3;
      brush.strokeStyle = INK;
      brush.stroke();
    });
  }

  const placeCity = (city: CityId, chosen: boolean) => {
    const point = at(city);
    if (!seen(point)) return;
    const big = BIG.has(city) || chosen;
    const size = big ? 14 : 12;
    const name: Line = {
      text: city,
      font: `${big ? 700 : 600} ${size}px ${FONT}`,
      height: size + 3,
      color: INK,
    };
    const job = game.jobs[city]!;
    const work: Line = {
      text: `→ ${job.to} ${money(job.pay)}`,
      font: `500 11px ${FONT}`,
      height: 13,
      color: "#3c4a4f",
    };
    const options =
      chosen || zoom >= JOBS_FROM ? [[name, work], [name]] : [[name]];
    for (const lines of options) {
      const width = Math.max(
        ...lines.map(({ font, text }) => widthOf(brush, font, text)),
      );
      const height = lines.reduce((sum, line) => sum + line.height, 0);
      const gap = radius + 3;
      const corners: [number, number, CanvasTextAlign][] = [
        [point.x + gap, point.y - height / 2, "left"],
        [point.x - gap - width, point.y - height / 2, "right"],
        [point.x - width / 2, point.y + gap, "center"],
        [point.x - width / 2, point.y - gap - height, "center"],
        [point.x + gap * 0.7, point.y + gap * 0.7, "left"],
        [point.x + gap * 0.7, point.y - gap * 0.7 - height, "left"],
        [point.x - gap * 0.7 - width, point.y + gap * 0.7, "right"],
        [point.x - gap * 0.7 - width, point.y - gap * 0.7 - height, "right"],
      ];
      for (const [x, y, align] of corners) {
        const box = { x0: x, y0: y, x1: x + width, y1: y + height };
        const cut = x < 0 || box.x1 > screen.width;
        if (cut || !room.add(box)) continue;
        hits.push({ box, selection: { kind: "spot", spot: city } });
        brush.textAlign = align;
        const from =
          align === "left" ? x : align === "right" ? x + width : point.x;
        let middle = y;
        for (const { text, font, height: tall, color } of lines) {
          brush.font = font;
          brush.lineWidth = 3.5;
          brush.strokeStyle = "rgb(251 250 244 / 85%)";
          brush.strokeText(text, from, middle + tall / 2);
          brush.fillStyle = color;
          brush.fillText(text, from, middle + tall / 2);
          middle += tall;
        }
        return;
      }
    }
  };

  const shields = (id: HighwayId, most: number) => {
    const font = `700 11px ${FONT}`;
    const text = onShield(id);
    const owner = ownerOf(game, id);
    const width = widthOf(brush, font, text) + 9;
    const put: Point[] = [];
    for (const anchor of ANCHORS.get(id)!) {
      if (put.length >= most) return;
      const point = toScreen(anchor);
      if (!seen(point, -10)) continue;
      if (
        put.some(
          (other) =>
            Math.hypot(other.x - point.x, other.y - point.y) < SHIELDS_APART,
        )
      )
        continue;
      const box = boxAround(point, width, 17);
      if (!room.add(box)) continue;
      put.push(point);
      hits.push({ box, selection: { kind: "highway", highway: id } });
      const free = owner === null;
      pill(
        brush,
        box,
        free ? PAPER : ownerColor(owner),
        free ? roadColor(id) : PAPER,
      );
      brush.font = font;
      brush.textAlign = "center";
      brush.fillStyle = free ? INK : "#fff";
      brush.fillText(text, point.x, point.y + 0.5);
    }
  };

  for (const { at: spot } of game.players)
    if (spot) room.force(boxAround(at(spot), 30, 22));
  // The dots of cities stay clear of other labels, if there is room.
  for (const city of zoom < CLEAR_FROM ? BIG : CITIES) {
    const point = at(city);
    if (seen(point)) room.force(boxAround(point, radius * 1.6, radius * 1.6));
  }
  const first = new Set<CityId>(
    [picked, target, offer?.to, player.at, last?.spot].filter(
      (spot): spot is SpotId => typeof spot === "string" && isCity(spot),
    ),
  );
  for (const city of first) placeCity(city, city === picked);
  const others = RANKED.filter((city) => !first.has(city));
  for (const city of others) if (BIG.has(city)) placeCity(city, false);
  const end = last?.spot ?? player.at;
  const near = end ? spotAt(end).highways : [];
  const chosen = selection?.kind === "highway" ? [selection.highway] : [];
  for (const id of new Set([...chosen, ...near])) shields(id, 3);
  for (const id of LONGEST_FIRST)
    if (!near.includes(id) && !chosen.includes(id)) shields(id, 4);
  for (const city of others) if (!BIG.has(city)) placeCity(city, false);
  for (const show of top) show();
}

/** Numbered, and in the colors of everyone who could be paid. */
function night(
  brush: CanvasRenderingContext2D,
  { x, y }: Point,
  number: number,
  ways: Night[],
) {
  const slice = (2 * Math.PI) / ways.length;
  ways.forEach(({ to }, i) => {
    brush.beginPath();
    if (ways.length > 1) brush.moveTo(x, y);
    brush.arc(x, y, 11, i * slice - Math.PI / 2, (i + 1) * slice - Math.PI / 2);
    brush.fillStyle = ownerColor(to);
    brush.fill();
  });
  brush.beginPath();
  brush.arc(x, y, 11, 0, 2 * Math.PI);
  brush.lineWidth = 2.5;
  brush.strokeStyle = "#fff";
  brush.stroke();
  brush.font = `800 13px ${FONT}`;
  brush.textAlign = "center";
  brush.fillStyle = "#fff";
  brush.fillText(String(number), x, y + 1);
  const { price } = ways[0]!;
  const text = price === 0 ? "Free" : money(price);
  brush.font = `700 11px ${FONT}`;
  brush.lineWidth = 3.5;
  brush.strokeStyle = PAPER;
  brush.strokeText(text, x, y + 21);
  brush.fillStyle = INK;
  brush.fillText(text, x, y + 21);
}

/** Names, shields, jobs and nights, always the same size on the screen. */
export function Labels({ game, seat, selection, plan }: Scene) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useMemo(
    () => ({ game, seat, selection, plan }),
    [game, seat, selection, plan],
  );
  useOverlay((toScreen, screen) => {
    const element = canvas.current!;
    const sharp = Math.min(2, window.devicePixelRatio);
    const [width, height] = [screen.width * sharp, screen.height * sharp];
    if (element.width !== width || element.height !== height) {
      element.width = width;
      element.height = height;
    }
    const brush = element.getContext("2d")!;
    brush.setTransform(sharp, 0, 0, sharp, 0, 0);
    brush.clearRect(0, 0, screen.width, screen.height);
    draw(brush, toScreen, screen, scene);
  });
  return <canvas ref={canvas} className="labels" aria-hidden="true" />;
}
