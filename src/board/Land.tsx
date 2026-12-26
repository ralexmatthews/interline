import { useMemo } from "react";
import {
  BufferGeometry,
  ExtrudeGeometry,
  MeshBasicMaterial,
  Shape,
  Vector2,
  Vector3,
} from "three";
import { LAND_EDGE, LAND_TOP, STATE_LINE } from "../ui/colors.ts";
import { LAND, STATE_LINES } from "./outline.ts";
import { LAYER, ORDER, toWorld } from "./space.ts";

const THICKNESS = 0.5;

// Unlit, so the colors are the ones in `colors.ts`.
const TOP = new MeshBasicMaterial({ color: LAND_TOP, toneMapped: false });
const EDGE = new MeshBasicMaterial({ color: LAND_EDGE, toneMapped: false });

function makeLand() {
  const shapes = LAND.map(
    (ring) =>
      new Shape(
        ring.map(([x, y]) => {
          const [across, , down] = toWorld({ x, y });
          return new Vector2(across, -down);
        }),
      ),
  );
  const slab = new ExtrudeGeometry(shapes, {
    depth: THICKNESS,
    bevelEnabled: false,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, -THICKNESS, 0);
  const points = STATE_LINES.flatMap((line) =>
    line.slice(1).flatMap(([x, y], i) => {
      const [px, py] = line[i]!;
      return [
        new Vector3(...toWorld({ x: px, y: py }, LAYER.border)),
        new Vector3(...toWorld({ x, y }, LAYER.border)),
      ];
    }),
  );
  return { slab, borders: new BufferGeometry().setFromPoints(points) };
}

export function Land() {
  const { slab, borders } = useMemo(() => makeLand(), []);
  return (
    <>
      <mesh
        geometry={slab}
        material={[TOP, EDGE]}
        renderOrder={ORDER.land}
        frustumCulled={false}
      />
      {/* Only the shadows of the trucks. */}
      <mesh rotation-x={-Math.PI / 2} position-y={LAYER.shadow} receiveShadow>
        <planeGeometry args={[120, 90]} />
        <shadowMaterial opacity={0.25} depthWrite={false} />
      </mesh>
      <lineSegments geometry={borders} renderOrder={ORDER.border}>
        <lineBasicMaterial color={STATE_LINE} toneMapped={false} />
      </lineSegments>
    </>
  );
}
