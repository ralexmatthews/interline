import { useMemo } from "react";
import {
  BufferGeometry,
  ExtrudeGeometry,
  MeshStandardMaterial,
  ReplaceStencilOp,
  Shape,
  Vector2,
  Vector3,
} from "three";
import { LAND_EDGE, LAND_TOP, STATE_LINE } from "../ui/colors.ts";
import { LAND, STATE_LINES } from "./outline.ts";
import { LAYER, toWorld } from "./space.ts";

const THICKNESS = 1.1;
/** Marks land, so region tints stop at the shore. */
export const LAND_STENCIL = 1;

const TOP = new MeshStandardMaterial({
  color: LAND_TOP,
  roughness: 0.85,
  stencilWrite: true,
  stencilRef: LAND_STENCIL,
  stencilZPass: ReplaceStencilOp,
});
const EDGE = new MeshStandardMaterial({ color: LAND_EDGE, roughness: 0.85 });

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
        castShadow
        receiveShadow
        renderOrder={-2}
      />
      <lineSegments geometry={borders}>
        <lineBasicMaterial color={STATE_LINE} />
      </lineSegments>
    </>
  );
}
