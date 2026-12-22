import {
  BoxGeometry,
  CylinderGeometry,
  LatheGeometry,
  MeshStandardMaterial,
  Vector2,
  type BufferGeometry,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const paints = new Map<string, MeshStandardMaterial>();

/**
 * One shared enamel paint per color. A little glow keeps the sides that face
 * the camera, away from the sun, from going dull.
 */
export function paint(color: string, glow = 0.22): MeshStandardMaterial {
  const key = `${color} ${glow}`;
  let material = paints.get(key);
  if (!material) {
    material = new MeshStandardMaterial({
      color,
      roughness: 0.45,
      emissive: color,
      emissiveIntensity: glow,
    });
    paints.set(key, material);
  }
  return material;
}

export const IRON = paint("#262d31");
export const BRASS = paint("#eebc4a");
export const PALE = paint("#fffaea");

/** One geometry per paint keeps a whole piece to a few draw calls. */
export function merge(...parts: BufferGeometry[]): BufferGeometry {
  return mergeGeometries(
    parts.map((part) => (part.index ? part.toNonIndexed() : part)),
  );
}

export const box = (x: number, y: number, z: number, round = 0.04) =>
  round > 0
    ? new RoundedBoxGeometry(x, y, z, 2, round)
    : new BoxGeometry(x, y, z);

/** Stands along y. */
export const rod = (top: number, bottom: number, height: number, sides = 24) =>
  new CylinderGeometry(top, bottom, height, sides);

/** Turned on a lathe round the y axis, from [radius, height] points. */
export const turned = (points: [number, number][], sides = 24) =>
  new LatheGeometry(
    points.map(([radius, y]) => new Vector2(radius, y)),
    sides,
  );

export function Part(props: { geometry: BufferGeometry; material: Material }) {
  return <mesh {...props} castShadow receiveShadow />;
}
