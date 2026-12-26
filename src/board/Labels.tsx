import { useMemo, useRef } from "react";
import { totalsOf, plannedNights, type Plan } from "../app/plan.ts";
import type { Selection } from "../app/tokens.ts";
import {
  isCity,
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
  SHIELD,
  shieldBox,
  styleOf,
  TAG,
  type Print,
} from "./labelPlan.ts";
import { boxAround, type Rect, type Screen } from "./layout.ts";
import { useOverlay, type ToScreen } from "./overlay.tsx";
import { growth, PIXELS } from "./size.ts";

/** Clear of the corner plates, in pixels. */
const TAG_ROOM = { top: 146, bottom: 160 };
const PRICE_FONT = TAG.font.replace("12px", "11px");
const NIGHT_FONT = TAG.font.replace("700 12px", "800 13px");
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
type Tag = { at: Point; text: string; fill: string; color: string; up: number };
/** A line as the crow flies. The way there is up to the player. */
type Flight = { from: Point; to: Point; color: string };
type Extras = {
  flights: Flight[];
  tags: Tag[];
  nights: { at: Point; ways: Night[] }[];
  picked: Point | null;
  /** What is written under each name, and where. */
  jobs: Map<CityId, { text: string; box: Rect }>;
};

/** Everything the game adds to the map. The camera plays no part in it. */
function extrasFor({ game, seat, selection, plan }: Scene): Extras {
  const player = game.players[seat]!;
  const mine = playerColor(player.id);
  const picked = selection?.kind === "spot" ? selection.spot : null;
  const offer = picked !== null && isCity(picked) ? game.jobs[picked]! : null;
  const target = player.job?.to ?? player.runTo;
  const last = plan.at(-1);

  const flights: Flight[] = [];
  const flight = (from: SpotId, to: SpotId, color: string) =>
    flights.push({ from: spotAt(from), to: spotAt(to), color });
  if (target && player.at) flight(player.at, target, mine);
  if (offer) flight(offer.from, offer.to, INK);

  const sideOf = (spot: SpotId) =>
    print().names.find(({ city }) => city === spot)?.side;
  const tags: Tag[] = [];
  const tag = (spot: SpotId, text: string, fill: string, color: string) =>
    tags.push({
      at: spotAt(spot),
      text,
      fill,
      color,
      // On the other side from the name.
      up: sideOf(spot)?.startsWith("above") ? -26 : 26,
    });
  if (target)
    tag(
      target,
      player.job ? `Deliver ${money(player.job.pay)}` : "Finish!",
      mine,
      "#fff",
    );
  if (offer && offer.to !== target)
    tag(offer.to, `Pays ${money(offer.pay)}`, INK, "#fff");
  if (last && last.spot !== target) {
    const dots = plural(plan.length, "dot");
    const day =
      seat === game.current ? ` · day ${totalsOf(game, plan).arrives}` : "";
    tag(last.spot, dots + day, ACCENT, INK);
  }

  const nights = plannedNights(game, plan, seat).map(
    ({ spot, nights: ways }) => ({ at: spotAt(spot), ways }),
  );
  const texts = Object.fromEntries(
    Object.entries(game.jobs).map(([city, { to, pay }]) => [
      city,
      `→ ${to} ${money(pay)}`,
    ]),
  );
  return {
    flights,
    tags,
    nights,
    picked: picked === null ? null : spotAt(picked),
    jobs: new Map(
      [...print().jobs(texts)].map(([city, box]) => [
        city,
        { text: texts[city]!, box },
      ]),
    ),
  };
}

const tagWidth = (text: string) => measure(TAG.font, text) + 14;

/** Jobs come into view as they get large enough to read, in pixels. */
const READABLE = { from: 6.5, to: 9 };
const JOB_SIZE = 8;

function draw(
  brush: CanvasRenderingContext2D,
  toScreen: ToScreen,
  screen: Screen,
  zoom: number,
  game: GameState,
  { flights, tags, nights, picked, jobs }: Extras,
) {
  const onScreen = (box: Rect) =>
    box.x1 > 0 && box.y1 > 0 && box.x0 < screen.width && box.y0 < screen.height;
  hits = [];
  brush.textBaseline = "middle";
  brush.lineJoin = "round";

  for (const { from, to, color } of flights) {
    const [a, b] = [toScreen(from), toScreen(to)];
    brush.beginPath();
    brush.moveTo(a.x, a.y);
    brush.lineTo(b.x, b.y);
    brush.setLineDash([2, 8]);
    brush.lineCap = "round";
    brush.lineWidth = 5;
    brush.strokeStyle = PAPER;
    brush.stroke();
    brush.lineWidth = 3;
    brush.strokeStyle = color;
    brush.stroke();
    brush.setLineDash([]);
  }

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
    for (const [city, { text, box }] of jobs)
      stamp(spotAt(city), box, { kind: "spot", spot: city }, () => {
        brush.globalAlpha = clear;
        write(text, box, JOB.font, "#3c4a4f");
      });
  for (const { city, box } of names)
    stamp(spotAt(city), box, { kind: "spot", spot: city }, () =>
      write(city, box, styleOf(city).font, INK),
    );

  for (const { at, text, fill, color, up } of tags) {
    const point = toScreen(at);
    const width = tagWidth(text);
    // Kept on the screen, so it shows the way to a place that is not.
    const keep = (value: number, low: number, high: number) =>
      Math.max(low, Math.min(high, value));
    const roomy = screen.height > TAG_ROOM.top + TAG_ROOM.bottom + 200;
    const box = boxAround(
      {
        x: keep(point.x, width / 2 + 6, screen.width - width / 2 - 6),
        y: keep(
          point.y - up,
          roomy ? TAG_ROOM.top : 80,
          screen.height - (roomy ? TAG_ROOM.bottom : 80),
        ),
      },
      width,
      TAG.height,
    );
    pill(brush, box, fill, PAPER);
    brush.font = TAG.font;
    brush.fillStyle = color;
    brush.textAlign = "center";
    brush.fillText(text, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2 + 1);
  }
  nights.forEach(({ at, ways }, i) => night(brush, toScreen(at), i + 1, ways));
  if (picked) {
    const { x, y } = toScreen(picked);
    brush.beginPath();
    brush.arc(x, y, PIXELS.city * growth(zoom) + 6, 0, 2 * Math.PI);
    brush.lineWidth = 3;
    brush.strokeStyle = INK;
    brush.stroke();
  }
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
  brush.font = NIGHT_FONT;
  brush.textAlign = "center";
  brush.fillStyle = "#fff";
  brush.fillText(String(number), x, y + 1);
  const { price } = ways[0]!;
  const text = price === 0 ? "Free" : money(price);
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
    draw(brush, toScreen, screen, zoom, game, extras);
  });
  return <canvas ref={canvas} className="labels" aria-hidden="true" />;
}
