import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import type { Board, Cargo, City, CityId } from "../data/railMap.ts";
import { payFor, type GameState, type PlayerId } from "../engine/index.ts";
import { CARGO_PATHS } from "../ui/cargo.tsx";
import { money } from "../ui/describe.ts";
import { CARGO_COLORS, ENAMEL, INK, PAPER } from "../ui/colors.ts";
import { CARD_HEIGHT, CARD_WIDTH, type LabelSpot } from "./geometry.ts";
import { FONT } from "./shapes.tsx";
import { CARDS, LAYER, SCALE, toWorld } from "./space.ts";

const PLANE = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** Canvas pixels for each map unit. */
const SHARP = 16;
/** The rest is in map units, before `CARDS`. */
const WIDTH = CARD_WIDTH / CARDS;
const HEIGHT = CARD_HEIGHT / CARDS;
const NAME_HEIGHT = 8.3;
const NAME_SIZE = 6.8;
const PAD = 2;
const EDGE = 0.5;
const CORNER = 1.6;
const ICON = 4.5;
const STEP = 4.6;
/** Width of the part for what the city makes. The rest is its order. */
const MAKES = 7.5;
const PAY_SIZE = 5.2;
const PAY_GAP = 0.9;

type Face = {
  makes: Cargo;
  isCapital: boolean;
  wants: Cargo;
  loads: number;
  pay: number;
};

/** The name on top; below it, what the city makes, then what it wants
 * and pays. */
function drawCard(name: string, face: Face, room: number) {
  const { makes, isCapital, wants, loads, pay } = face;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = `${isCapital ? 700 : 600} ${NAME_SIZE}px ${FONT}`;
  context.font = font;
  const letters = context.measureText(name).width;
  const width = Math.min(room, Math.max(WIDTH, letters + PAD * 2));
  canvas.width = Math.ceil(width * SHARP);
  canvas.height = Math.ceil(HEIGHT * SHARP);
  context.scale(SHARP, SHARP);

  const inset = EDGE / 2;
  context.beginPath();
  context.roundRect(inset, inset, width - EDGE, HEIGHT - EDGE, CORNER - inset);
  context.fillStyle = PAPER;
  context.fill();
  context.save();
  context.clip();
  if (isCapital) {
    context.fillStyle = ENAMEL;
    context.fillRect(0, 0, width, NAME_HEIGHT);
  }
  context.fillStyle = CARGO_COLORS[makes].fill;
  context.fillRect(0, NAME_HEIGHT, MAKES, HEIGHT);
  context.fillStyle = CARGO_COLORS[wants].fill;
  context.fillRect(MAKES, NAME_HEIGHT, width, HEIGHT);
  context.restore();
  context.strokeStyle = INK;
  context.lineWidth = EDGE;
  context.stroke();
  context.beginPath();
  context.moveTo(0, NAME_HEIGHT);
  context.lineTo(width, NAME_HEIGHT);
  context.moveTo(MAKES, NAME_HEIGHT);
  context.lineTo(MAKES, HEIGHT);
  context.stroke();

  context.font = font;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = isCapital ? "#ffffff" : INK;
  context.fillText(name, width / 2, NAME_HEIGHT / 2 + 0.6, width - PAD);

  const middle = (NAME_HEIGHT + HEIGHT - inset) / 2;
  const icons = (cargo: Cargo, count: number, left: number) => {
    for (let i = 0; i < count; i++) {
      context.save();
      context.translate(left + i * STEP, middle - ICON / 2);
      context.scale(ICON / 24, ICON / 24);
      context.fillStyle = CARGO_COLORS[cargo].mark;
      context.fill(new Path2D(CARGO_PATHS[cargo]));
      context.restore();
    }
  };
  icons(makes, 1, (MAKES - ICON) / 2);

  const price = money(pay);
  context.font = `700 ${PAY_SIZE}px ${FONT}`;
  const held = loads * STEP - (STEP - ICON);
  const space = width - MAKES - PAY_GAP * 3 - held;
  const letterWidth = Math.min(space, context.measureText(price).width);
  const left = MAKES + (width - MAKES - held - PAY_GAP - letterWidth) / 2;
  icons(wants, loads, left);
  context.textAlign = "left";
  context.fillStyle = CARGO_COLORS[wants].mark;
  context.fillText(price, left + held + PAY_GAP, middle + 0.4, space);

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const material = new MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return { map, material, width: width * CARDS };
}

function Card(props: {
  city: City;
  wants: Cargo;
  loads: number;
  pay: number;
  spot: LabelSpot;
}) {
  const { city, wants, loads, pay, spot } = props;
  const { x0, x1, y0, y1, align } = spot;
  const { material, map, width } = useMemo(
    () => drawCard(city.id, { ...city, wants, loads, pay }, (x1 - x0) / CARDS),
    [city, wants, loads, pay, x0, x1],
  );
  useEffect(
    () => () => {
      map.dispose();
      material.dispose();
    },
    [map, material],
  );
  const spare = x1 - x0 - width;
  const left = x0 + { left: 0, center: spare / 2, right: spare }[align];
  return (
    <mesh
      geometry={PLANE}
      material={material}
      position={toWorld({ x: left + width / 2, y: (y0 + y1) / 2 }, LAYER.card)}
      scale={[width * SCALE, 1, CARD_HEIGHT * SCALE]}
      renderOrder={3}
    />
  );
}

export function CityCards(props: {
  board: Board;
  game: GameState;
  /** Whose pay is shown. */
  viewer: PlayerId;
  labels: ReadonlyMap<CityId, LabelSpot>;
}) {
  const { board, game, viewer, labels } = props;
  return [...board.cities.values()].map((city) => {
    const order = game.orders[city.id]!;
    return (
      <Card
        key={city.id}
        city={city}
        wants={order.cargo}
        loads={order.loads}
        pay={payFor(game, viewer, order)}
        spot={labels.get(city.id)!}
      />
    );
  });
}
