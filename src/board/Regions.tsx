import { useMemo } from "react";
import { EqualStencilFunc, Shape, ShapeGeometry } from "three";
import type { Board } from "../data/railMap.ts";
import { CARGO_COLORS, PLAIN_TINT } from "../ui/colors.ts";
import { regionPatch } from "./geometry.ts";
import { LAND_STENCIL } from "./Land.tsx";
import { regionNameSpots } from "./nameSpots.ts";
import { onLand } from "./outline.ts";
import { RegionName } from "./RegionName.tsx";
import { LAYER, SCALE, toWorld } from "./space.ts";

export function Regions({ board }: { board: Board }) {
  const patches = useMemo(() => {
    const names = regionNameSpots(board, onLand);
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
      const spot = names.get(region)!;
      const specialty = board.specialties.get(region)!;
      const tint = specialty ? CARGO_COLORS[specialty].tint : PLAIN_TINT;
      return { region, middle, spot, geometry, tint, specialty };
    });
  }, [board]);
  return patches.map(({ region, middle, spot, geometry, tint, specialty }) => (
    <group key={region}>
      <mesh
        geometry={geometry}
        position={toWorld(middle, LAYER.patch)}
        renderOrder={-1}
        receiveShadow
      >
        <meshStandardMaterial
          color={tint}
          transparent
          opacity={0.75}
          depthWrite={false}
          stencilWrite
          stencilRef={LAND_STENCIL}
          stencilFunc={EqualStencilFunc}
        />
      </mesh>
      <RegionName spot={spot} specialty={specialty} />
    </group>
  ));
}
