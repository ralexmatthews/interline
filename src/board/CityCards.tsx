import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import type { Board, Cargo, City, CityId } from "../data/railMap.ts";
import type { GameState, Order } from "../engine/index.ts";
import { CARGO_PATHS } from "../ui/cargo.tsx";
import { ENAMEL, INK, PAPER } from "../ui/colors.ts";
import { CARD_HEIGHT, CARD_WIDTH, type LabelSpot } from "./geometry.ts";
import { FONT } from "./shapes.tsx";
import { LAYER, SCALE, toWorld } from "./space.ts";

const PLANE = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** Canvas pixels for each map unit. */
const SHARP = 12;
/** The rest is in map units. */
const NAME_HEIGHT = 10;
const NAME_SIZE = 7.9;
const PAD = 2.5;
const EDGE = 0.7;
const CORNER = 2;
const ICON = 7;
const STEP = 7.3;

type Face = { makes: Cargo; order: Order; isCapital: boolean };

/** The name on top; below it, what the city makes and what it wants. */
function drawCard(name: string, face: Face, room: number) {
  const { makes, order, isCapital } = face;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = `${isCapital ? 700 : 600} ${NAME_SIZE}px ${FONT}`;
  context.font = font;
  const letters = context.measureText(name).width;
  const width = Math.min(room, Math.max(CARD_WIDTH, letters + PAD * 2));
  canvas.width = Math.ceil(width * SHARP);
  canvas.height = CARD_HEIGHT * SHARP;
  context.scale(SHARP, SHARP);

  const inset = EDGE / 2;
  context.beginPath();
  context.roundRect(
    inset,
    inset,
    width - EDGE,
    CARD_HEIGHT - EDGE,
    CORNER - inset,
  );
  context.fillStyle = PAPER;
  context.fill();
  context.save();
  context.clip();
  if (isCapital) {
    context.fillStyle = ENAMEL;
    context.fillRect(0, 0, width, NAME_HEIGHT);
  }
  context.restore();
  context.strokeStyle = INK;
  context.lineWidth = EDGE;
  context.stroke();
  context.beginPath();
  context.moveTo(0, NAME_HEIGHT);
  context.lineTo(width, NAME_HEIGHT);
  context.moveTo(width / 2, NAME_HEIGHT);
  context.lineTo(width / 2, CARD_HEIGHT);
  context.stroke();

  context.font = font;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = isCapital ? "#ffffff" : INK;
  context.fillText(name, width / 2, NAME_HEIGHT / 2 + 0.7, width - PAD);

  const icons = (cargo: Cargo, count: number, middle: number) => {
    for (let i = 0; i < count; i++) {
      context.save();
      context.translate(
        middle + (i - (count - 1) / 2) * STEP - ICON / 2,
        (NAME_HEIGHT + CARD_HEIGHT - inset - ICON) / 2,
      );
      context.scale(ICON / 24, ICON / 24);
      context.fillStyle = INK;
      context.fill(new Path2D(CARGO_PATHS[cargo]));
      context.restore();
    }
  };
  icons(makes, 1, width / 4);
  icons(order.cargo, order.loads, (width * 3) / 4);

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const material = new MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return { map, material, width };
}

function Card(props: { city: City; order: Order; spot: LabelSpot }) {
  const { city, order, spot } = props;
  const { x0, x1, y0, y1, align } = spot;
  const { material, map, width } = useMemo(
    () => drawCard(city.id, { ...city, order }, x1 - x0),
    [city, order, x0, x1],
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
  orders: GameState["orders"];
  labels: ReadonlyMap<CityId, LabelSpot>;
}) {
  const { board, orders, labels } = props;
  return [...board.cities.values()].map((city) => (
    <Card
      key={city.id}
      city={city}
      order={orders[city.id]!}
      spot={labels.get(city.id)!}
    />
  ));
}
