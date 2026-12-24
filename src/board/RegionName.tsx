import { useEffect, useMemo } from "react";
import { CanvasTexture, PlaneGeometry, SRGBColorSpace } from "three";
import { CARGOS, type Cargo } from "../data/railMap.ts";
import { CARGO_PATHS } from "../ui/cargo.tsx";
import { REGION_NAME } from "../ui/colors.ts";
import { LINE, SYMBOL, SYMBOL_GAP, type NameSpot } from "./nameSpots.ts";
import { FONT } from "./shapes.tsx";
import { LAYER, SCALE, toWorld } from "./space.ts";

const PLANE = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** Canvas pixels for each letter height. */
const SHARP = 128;
/** The rest is in letter heights. */
const CAPITALS = 0.71;
/** Between the four cargos of a region with no specialty. */
const BETWEEN = 0.08;
const NAME_FONT = `800 ${SHARP}px ${FONT}`;

function drawName(lines: string[], specialty: Cargo | null) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;

  context.font = NAME_FONT;
  const letters =
    Math.max(...lines.map((line) => context.measureText(line).width)) / SHARP;
  const width = letters + SYMBOL_GAP + SYMBOL;
  const height = Math.max(SYMBOL, lines.length * LINE);
  canvas.width = Math.ceil(width * SHARP);
  canvas.height = Math.ceil(height * SHARP);

  context.font = NAME_FONT;
  context.fillStyle = REGION_NAME;
  lines.forEach((line, i) => {
    const middle = height / 2 + (i - (lines.length - 1) / 2) * LINE;
    context.fillText(line, 0, (middle + CAPITALS / 2) * SHARP);
  });

  const cargos = specialty ? [specialty] : CARGOS;
  const size = specialty ? SYMBOL : (SYMBOL - BETWEEN) / 2;
  cargos.forEach((cargo, i) => {
    const left = letters + SYMBOL_GAP + (i % 2) * (size + BETWEEN);
    const top = (height - SYMBOL) / 2 + Math.floor(i / 2) * (size + BETWEEN);
    context.save();
    context.translate(left * SHARP, top * SHARP);
    context.scale((size * SHARP) / 24, (size * SHARP) / 24);
    context.fill(new Path2D(CARGO_PATHS[cargo]));
    context.restore();
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, width, height };
}

/** With the cargo the region is known for beside it, or all four. */
export function RegionName(props: { spot: NameSpot; specialty: Cargo | null }) {
  const { spot, specialty } = props;
  const drawn = useMemo(
    () => drawName(spot.lines, specialty),
    [spot, specialty],
  );
  useEffect(() => () => drawn.texture.dispose(), [drawn]);
  // The spot goes by a usual letter width, so the drawn name is fitted to it.
  const size = Math.min(spot.width / drawn.width, spot.height / drawn.height);
  return (
    <mesh
      geometry={PLANE}
      position={toWorld(spot.at, LAYER.regionName)}
      rotation-y={-spot.turn}
      scale={[drawn.width * size * SCALE, 1, drawn.height * size * SCALE]}
      // Over the region's tint and under the bare tracks.
      renderOrder={-0.5}
    >
      <meshBasicMaterial
        map={drawn.texture}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
