import { useMemo, useRef } from "react";
import { totalsOf, plannedNights, type Plan } from "../app/plan.ts";
import type { Selection } from "../app/tokens.ts";
import {
  spotAt,
  type CityId,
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
import {
  JOB,
  onShield,
  PRINTED,
  printMap,
  type JobLabel,
  type JobText,
  SHIELD,
  shieldBox,
  styleOf,
  TAG,
  type Print,
} from "./labelPlan.ts";
import {
  boxAround,
  inSight,
  platesOver,
  roomOn,
  signFor,
  type Rect,
  type Screen,
} from "./layout.ts";
import { useOverlay, type ToScreen } from "./overlay.tsx";
import { growth, PIXELS } from "./size.ts";

const SIGN = { font: TAG.font.replace("12px", "13px"), height: 27, arrow: 20 };
const PRICE_FONT = TAG.font.replace("12px", "11px");
const NIGHT_FONT = TAG.font.replace("700 12px", "800 13px");
/** `look` is what to show for a sign, in place of selecting something. */
type Hit = { box: Rect; selection?: Selection; look?: Point[] };
let hits: Hit[] = [];
let busy: Rect[] = [];

/** What buttons on the board should not cover: tags, signs and the truck. */
export const busyParts = (): readonly Rect[] => busy;

/** What the label at this place on the screen stands for. */
export const labelAt = ({ x, y }: Point): Omit<Hit, "box"> | null =>
  hits.find(
    ({ box }) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1,
  ) ?? null;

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
  round = 5,
) {
  brush.beginPath();
  brush.roundRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, round);
  brush.fillStyle = fill;
  brush.fill();
  brush.lineWidth = 1.5;
  brush.strokeStyle = edge;
  brush.stroke();
}

const measuring = document.createElement("canvas").getContext("2d")!;
const measure = (font: string, text: string) => widthOf(measuring, font, text);
let printed: Print | null = null;
const print = (): Print => (printed ??= printMap(measure));

/** The rest of what the overlay shows, worked out once per change. */
type Scene = {
  game: GameState;
  seat: number;
  selection: Selection | null;
  plan: Plan;
};
type Tag = {
  at: Point;
  text: string;
  fill: string;
  color: string;
  up: number;
  /** Shown with an arrow when the place is out of sight. */
  sign?: Sign;
};
type Sign = { text: string; look: Point[] };
type Extras = {
  tags: Tag[];
  nights: { at: Point; ways: Night[]; buy?: string }[];
  picked: Point | null;
  truck: Point | null;
  /** What is written under each name, and where. */
  jobs: Map<CityId, JobLabel>;
  /** Both ends of the job that was just taken, or where the one in the picked
   * city goes. */
  ends: Point[];
};

/** Everything the game adds to the map. The camera plays no part in it. */
function extrasFor({ game, seat, selection, plan }: Scene): Extras {
  const player = game.players[seat]!;
  const mine = playerColor(player.id);
  const picked = selection?.kind === "spot" ? selection.spot : null;
  const offer = picked === null ? null : (game.jobs[picked] ?? null);
  const trip = selection?.kind === "trip" ? selection : null;
  const target = player.job?.to ?? player.runTo;
  const last = plan.at(-1);

  const sideOf = (spot: SpotId) =>
    print().names.find(({ city }) => city === spot)?.side;
  const tags: Tag[] = [];
  const tag = (
    spot: SpotId,
    text: string,
    fill: string,
    color: string,
    from?: SpotId | null,
  ) =>
    tags.push({
      at: spotAt(spot),
      text,
      fill,
      color,
      // On the other side from the name.
      up: sideOf(spot)?.startsWith("above") ? -26 : 26,
      ...(from && { sign: { text: spot, look: [spotAt(from), spotAt(spot)] } }),
    });
  if (target)
    tag(
      target,
      !player.job
        ? "Finish!"
        : // From far away, names on the map are too small to read.
          trip
          ? `${target} ${money(player.job.pay)}`
          : `Deliver ${money(player.job.pay)}`,
      mine,
      "#fff",
      player.at,
    );
  if (trip) tag(trip.from, trip.from, INK, "#fff");
  // Not taken yet.
  const maybe = trip && !player.job ? game.jobs[trip.from] : null;
  if (maybe) tag(maybe.to, `${maybe.to} ${money(maybe.pay)}`, mine, "#fff");
  if (offer && offer.to !== target)
    tag(offer.to, `Pays ${money(offer.pay)}`, INK, "#fff", offer.from);
  if (last && last.spot !== target && last.spot !== trip?.to) {
    const dots = plural(plan.length, "dot");
    const day =
      seat === game.current ? ` · day ${totalsOf(game, plan).arrives}` : "";
    tag(last.spot, dots + day, ACCENT, INK);
  }

  const nights = plannedNights(game, plan, seat).map(
    ({ spot, buy, nights: ways }) => ({ at: spotAt(spot), ways, buy }),
  );
  const texts = Object.fromEntries(
    Object.entries(game.jobs).map(([city, { to, pay }]) => [
      city,
      [`→ ${to}`, money(pay)] satisfies JobText,
    ]),
  );
  return {
    tags,
    nights,
    picked: picked === null ? null : spotAt(picked),
    truck: player.at ? spotAt(player.at) : null,
    jobs: print().jobs(texts),
    ends: (trip ? [trip.from, trip.to] : offer ? [offer.to] : []).map(spotAt),
  };
}

const tagWidth = (text: string) => measure(TAG.font, text) + 14;

/** Jobs come into view as they get large enough to read, in pixels. */
const READABLE = { from: 6, to: 8 };
const JOB_SIZE = 9;

function draw(
  brush: CanvasRenderingContext2D,
  toScreen: ToScreen,
  screen: Screen,
  zoom: number,
  game: GameState,
  { tags, nights, picked, truck, jobs, ends }: Extras,
  room: Rect,
  plates: readonly Rect[],
) {
  const onScreen = (box: Rect) =>
    box.x1 > 0 && box.y1 > 0 && box.x0 < screen.width && box.y0 < screen.height;
  hits = [];
  brush.textBaseline = "middle";
  brush.lineJoin = "round";

  /** Draws around a place at the size the map has there. Boxes and texts are
   * as laid out, and what is under a tap is noted as it shows. */
  const stamp = (
    place: Point,
    box: Rect,
    selection: Selection,
    paint: () => void,
  ) => {
    const { x, y } = toScreen(place);
    const [left, right] = [
      toScreen({ x: place.x - 5, y: place.y }),
      toScreen({ x: place.x + 5, y: place.y }),
    ];
    const scale = (right.x - left.x) / 10 / PRINTED;
    const there: Rect = {
      x0: x + box.x0 * scale,
      y0: y + box.y0 * scale,
      x1: x + box.x1 * scale,
      y1: y + box.y1 * scale,
    };
    if (!onScreen(there)) return;
    // Names win over the shields and jobs they touch.
    hits.unshift({ box: there, selection });
    brush.save();
    brush.translate(x, y);
    brush.scale(scale, scale);
    paint();
    brush.restore();
  };
  const write = (text: string, box: Rect, font: string, color: string) => {
    const middle = (box.y0 + box.y1) / 2;
    brush.font = font;
    brush.textAlign = "left";
    brush.lineWidth = 3;
    brush.strokeStyle = "rgb(251 250 244 / 85%)";
    brush.strokeText(text, box.x0, middle);
    brush.fillStyle = color;
    brush.fillText(text, box.x0, middle);
  };
  const { names, shields } = print();
  for (const { highway, at: place } of shields) {
    const box = shieldBox(highway, measure);
    stamp(place, box, { kind: "highway", highway }, () => {
      const owner = ownerOf(game, highway);
      const free = owner === null;
      pill(
        brush,
        box,
        free ? PAPER : ownerColor(owner),
        free ? roadColor(highway) : PAPER,
      );
      brush.font = SHIELD.font;
      brush.textAlign = "center";
      brush.fillStyle = free ? INK : "#fff";
      brush.fillText(onShield(highway), 0, 0.5);
    });
  }
  const size = (zoom / PRINTED) * JOB_SIZE;
  const { from, to } = READABLE;
  const clear = Math.max(0, Math.min(1, (size - from) / (to - from)));
  if (clear > 0)
    for (const [city, { lines, box }] of jobs)
      stamp(spotAt(city), box, { kind: "spot", spot: city }, () => {
        brush.globalAlpha = clear;
        lines.forEach((line, i) => {
          const y0 = box.y0 + i * JOB.height;
          const row = { ...box, y0, y1: y0 + JOB.height };
          write(line, row, JOB.font, "#3c4a4f");
        });
      });
  for (const { city, box } of names)
    stamp(spotAt(city), box, { kind: "spot", spot: city }, () =>
      write(city, box, styleOf(city).font, INK),
    );

  const around = PIXELS.city * growth(zoom);
  for (const end of ends) {
    const { x, y } = toScreen(end);
    ring(brush, { x, y }, around + 9, INK, 8);
    ring(brush, { x, y }, around + 9, ACCENT, 5);
  }

  const taken: Rect[] = [];
  const signs: (Sign & { point: Point; fill: string; color: string })[] = [];
  for (const { at, text, fill, color, up, sign } of tags) {
    const point = toScreen(at);
    const half = tagWidth(text) / 2;
    const x = Math.max(half + 6, Math.min(screen.width - half - 6, point.x));
    const box = boxAround({ x, y: point.y - up }, half * 2, TAG.height);
    if (sign && !inSight(point, box, screen, plates)) {
      signs.push({ point, fill, color, ...sign });
      continue;
    }
    taken.push(box);
    pill(brush, box, fill, PAPER);
    brush.font = TAG.font;
    brush.fillStyle = color;
    brush.textAlign = "center";
    brush.fillText(text, x, point.y - up + 1);
  }
  if (truck) taken.push(boxAround(toScreen(truck), 50, 36));
  // Signs can go anywhere, so they keep off all the rest.
  const marks = nights.map(({ at }) => {
    const { x, y } = toScreen(at);
    return boxAround({ x, y: y + 9 }, 52, 44);
  });
  if (picked) marks.push(boxAround(toScreen(picked), 36, 36));
  for (const { point, text, look, fill, color } of signs) {
    const width = measure(SIGN.font, text) + SIGN.arrow + 26;
    const needs = { width, height: SIGN.height };
    const off = [...plates, ...taken, ...marks];
    const box = signFor(point, needs, room, off);
    taken.push(box);
    hits.unshift({ box, look });
    drawSign(brush, box, point, text, fill, color);
  }
  busy = taken;
  nights.forEach(({ at, ways, buy }, i) =>
    night(brush, toScreen(at), i + 1, ways, buy),
  );
  if (picked) ring(brush, toScreen(picked), around + 6, INK, 3);
}

function ring(
  brush: CanvasRenderingContext2D,
  { x, y }: Point,
  radius: number,
  color: string,
  width: number,
) {
  brush.beginPath();
  brush.arc(x, y, radius, 0, 2 * Math.PI);
  brush.lineWidth = width;
  brush.strokeStyle = color;
  brush.stroke();
}

/** A name with an arrow toward `place`. */
function drawSign(
  brush: CanvasRenderingContext2D,
  box: Rect,
  place: Point,
  text: string,
  fill: string,
  color: string,
) {
  const middle = (box.y0 + box.y1) / 2;
  pill(brush, box, fill, "#fff", SIGN.height / 2);
  brush.font = SIGN.font;
  brush.fillStyle = color;
  brush.textAlign = "left";
  brush.fillText(text, box.x0 + SIGN.arrow + 13, middle + 1);
  brush.save();
  brush.translate(box.x0 + SIGN.arrow, middle);
  brush.rotate(Math.atan2(place.y - middle, place.x - (box.x0 + box.x1) / 2));
  brush.beginPath();
  brush.moveTo(-6, 0);
  brush.lineTo(6, 0);
  brush.moveTo(1, -5);
  brush.lineTo(6, 0);
  brush.lineTo(1, 5);
  brush.lineWidth = 2.4;
  brush.lineCap = "round";
  brush.strokeStyle = color;
  brush.stroke();
  brush.restore();
}

/** Numbered, and in the colors of everyone who could be paid. */
function night(
  brush: CanvasRenderingContext2D,
  { x, y }: Point,
  number: number,
  ways: Night[],
  buy?: string,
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
  brush.font = NIGHT_FONT;
  brush.textAlign = "center";
  brush.fillStyle = "#fff";
  brush.fillText(String(number), x, y + 1);
  const { price } = ways[0]!;
  const text = buy ? `Buy ${buy}` : price === 0 ? "Free" : money(price);
  brush.font = PRICE_FONT;
  brush.lineWidth = 3.5;
  brush.strokeStyle = PAPER;
  brush.strokeText(text, x, y + 21);
  brush.fillStyle = INK;
  brush.fillText(text, x, y + 21);
}

/** Names, shields and jobs, printed on the map, and the game's own marks over
 * them, which are always the same size on the screen. */
export function Labels({ game, seat, selection, plan }: Scene) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const extras = useMemo(
    () => extrasFor({ game, seat, selection, plan }),
    [game, seat, selection, plan],
  );
  useOverlay((toScreen, screen, zoom) => {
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
    draw(
      brush,
      toScreen,
      screen,
      zoom,
      game,
      extras,
      roomOn(element),
      platesOver(element),
    );
  });
  return <canvas ref={canvas} className="labels" aria-hidden="true" />;
}
