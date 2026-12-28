import {
  BoxGeometry,
  CylinderGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NotEqualStencilFunc,
  ReplaceStencilOp,
  Vector2,
  type BufferGeometry,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LAYER, SUN } from "../space.ts";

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

export function Part(props: { geometry: BufferGeometry; material: Material }) {
  return <mesh {...props} />;
}

/** Lays a shape flat on the board, away from the sun. A shadow map would do the
 * same, but has to be drawn and looked up for the whole country in every frame,
 * which drains batteries. */
const SHADOW = new MeshBasicMaterial({
  color: "#000000",
  opacity: 0.25,
  transparent: true,
  depthWrite: false,
  // Darkens each pixel once, however many parts are over it.
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: NotEqualStencilFunc,
  stencilZPass: ReplaceStencilOp,
});
SHADOW.onBeforeCompile = (shader) => {
  const [x, y, z] = SUN;
  shader.uniforms.slant = { value: new Vector2(-x / y, -z / y) };
  shader.uniforms.ground = { value: LAYER.shadow };
  shader.vertexShader =
    `uniform vec2 slant;\nuniform float ground;\n${shader.vertexShader}`.replace(
      "#include <project_vertex>",
      `vec4 laid = modelMatrix * vec4(transformed, 1.0);
      laid.xz += (laid.y - ground) * slant;
      laid.y = ground;
      vec4 mvPosition = viewMatrix * laid;
      gl_Position = projectionMatrix * mvPosition;`,
    );
};

export function Shadow({ geometry }: { geometry: BufferGeometry }) {
  return <mesh geometry={geometry} material={SHADOW} frustumCulled={false} />;
}
