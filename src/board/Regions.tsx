import { useMemo } from "react";
import { EqualStencilFunc, Shape, ShapeGeometry } from "three";
import type { Board, CityId } from "../data/railMap.ts";
import { PATCHES, REGION_NAME } from "../ui/colors.ts";
import {
  REGION_NAME_HEIGHT,
  regionNameSpots,
  regionPatch,
  type Rect,
} from "./geometry.ts";
import { LAND_STENCIL } from "./Land.tsx";
import { onLand } from "./outline.ts";
import { Words } from "./shapes.tsx";
import { LAYER, SCALE, toWorld } from "./space.ts";

export function Regions(props: {
  board: Board;
  labels: ReadonlyMap<CityId, Rect>;
}) {
  const { board, labels } = props;
  const patches = useMemo(() => {
    const names = regionNameSpots(board, labels, onLand);
    return board.regions.map((region) => {
      const cities = board.citiesByRegion
        .get(region)!
        .map((city) => board.cities.get(city)!);
      const middle = {
        x: cities.reduce((sum, c) => sum + c.x, 0) / cities.length,
        y: cities.reduce((sum, c) => sum + c.y, 0) / cities.length,
      };
      const shape = new Shape();
      regionPatch(cities).forEach(({ x, y }, i) => {
        const px = (x - middle.x) * SCALE;
        const py = -(y - middle.y) * SCALE;
        if (i === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      });
      const geometry = new ShapeGeometry(shape).rotateX(-Math.PI / 2);
      const { x0, y0, x1, y1 } = names.get(region)!;
      const name = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
      return { region, middle, name, geometry };
    });
  }, [board, labels]);
  return patches.map(({ region, middle, name, geometry }, i) => (
    <group key={region}>
      <mesh
        geometry={geometry}
        position={toWorld(middle, LAYER.patch)}
        renderOrder={-1}
        receiveShadow
      >
        <meshStandardMaterial
          color={PATCHES[i % PATCHES.length]!}
          transparent
          opacity={0.75}
          depthWrite={false}
          stencilWrite
          stencilRef={LAND_STENCIL}
          stencilFunc={EqualStencilFunc}
        />
      </mesh>
      <Words
        text={region.toUpperCase()}
        at={name}
        size={REGION_NAME_HEIGHT}
        color={REGION_NAME}
        weight={800}
        height={LAYER.regionName}
      />
    </group>
  ));
}
