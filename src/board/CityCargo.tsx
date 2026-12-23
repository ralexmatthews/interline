import {
  CanvasTexture,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import type { Board, Cargo, CityId } from "../data/railMap.ts";
import type { GameState, Order } from "../engine/index.ts";
import { CARGO_PATHS } from "../ui/cargo.tsx";
import { INK, PAPER } from "../ui/colors.ts";
import {
  CARGO_ROW_HEIGHT as TALL,
  CARGO_ROW_WIDTH,
  type LabelSpot,
} from "./geometry.ts";
import { LAYER, SCALE, toWorld } from "./space.ts";

const PLANE = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** Canvas pixels for each map unit. */
const SHARP = 10;
/** Where the arrow and the first load wanted start, in map units. */
const ARROW = 10.4;
const WANTS = 15.4;
const ICON = 8.2;
const STEP = (CARGO_ROW_WIDTH - WANTS) / 3;

type Row = { material: MeshBasicMaterial; width: number };

function drawRow(makes: Cargo, { cargo, loads }: Order): Row {
  const width = WANTS + STEP * loads;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * SHARP);
  canvas.height = TALL * SHARP;
  const context = canvas.getContext("2d")!;
  context.scale(SHARP, SHARP);
  const box = (x: number, w: number, color: string) => {
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(x, 0, w, TALL, 2);
    context.fill();
  };
  const icon = (shape: Cargo, x: number, color: string) => {
    context.save();
    context.translate(x, (TALL - ICON) / 2);
    context.scale(ICON / 24, ICON / 24);
    context.fillStyle = color;
    context.fill(new Path2D(CARGO_PATHS[shape]));
    context.restore();
  };
  box(0, width, PAPER);
  box(0, TALL, INK);
  icon(makes, (TALL - ICON) / 2, PAPER);
  context.fillStyle = INK;
  context.fill(new Path2D(`M${ARROW} ${TALL / 2 - 2.4}l3.8 2.4l-3.8 2.4z`));
  for (let i = 0; i < loads; i++)
    icon(cargo, WANTS + i * STEP + (STEP - ICON) / 2, INK);

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const material = new MeshBasicMaterial({
    map,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  return { material, width };
}

const rows = new Map<string, Row>();

/** Cities with the same row share its texture. */
function rowFor(makes: Cargo, order: Order): Row {
  const key = `${makes} ${order.cargo} ${order.loads}`;
  const row = rows.get(key) ?? drawRow(makes, order);
  rows.set(key, row);
  return row;
}

/** What each city makes, and the order it wants filled. */
export function CityCargo(props: {
  board: Board;
  orders: GameState["orders"];
  labels: ReadonlyMap<CityId, LabelSpot>;
}) {
  const { board, orders, labels } = props;
  return [...board.cities.values()].map(({ id, makes }) => {
    const { x0, x1, y1, align } = labels.get(id)!;
    const { material, width } = rowFor(makes, orders[id]!);
    const spare = x1 - x0 - width;
    const left = x0 + { left: 0, center: spare / 2, right: spare }[align];
    const middle = { x: left + width / 2, y: y1 - TALL / 2 };
    return (
      <mesh
        key={id}
        geometry={PLANE}
        material={material}
        position={toWorld(middle, LAYER.label)}
        scale={[width * SCALE, 1, TALL * SCALE]}
        renderOrder={3}
      />
    );
  });
}
