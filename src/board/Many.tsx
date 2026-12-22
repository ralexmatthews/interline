import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import {
  Color,
  Matrix4,
  type BufferGeometry,
  type InstancedMesh,
  type Material,
} from "three";

export type Copy = { matrix: Matrix4; color?: string };

const paint = new Color();

/** Draws many copies of one shape at once. */
export function Many(props: {
  geometry: BufferGeometry;
  material: Material;
  copies: readonly Copy[];
  castShadow?: boolean;
}) {
  const { geometry, material, copies, castShadow = false } = props;
  const mesh = useRef<InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const target = mesh.current;
    if (!target) return;
    copies.forEach(({ matrix, color }, i) => {
      target.setMatrixAt(i, matrix);
      if (color) target.setColorAt(i, paint.set(color));
    });
    target.instanceMatrix.needsUpdate = true;
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
    invalidate();
  }, [copies, invalidate]);
  if (copies.length === 0) return null;
  return (
    <instancedMesh
      key={copies.length}
      ref={mesh}
      args={[geometry, material, copies.length]}
      castShadow={castShadow}
      receiveShadow
      frustumCulled={false}
    />
  );
}
