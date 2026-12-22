import { ExtrudeGeometry, Shape, type BufferGeometry } from "three";
import { BRASS, box, IRON, merge, paint, Part, rod, turned } from "./parts.tsx";

const AXIS = 0.76;
const DRIVERS = [-0.2, 0.36];
const SIDES = [-1, 1];

/** Turned parts that lie along the boiler. Heights become x. */
const alongBoiler = (points: [number, number][]) =>
  turned(points)
    .rotateZ(-Math.PI / 2)
    .translate(0, AXIS, 0);

const band = (x: number, radius: number) =>
  alongBoiler([
    [radius, x - 0.04],
    [radius + 0.03, x - 0.025],
    [radius + 0.03, x + 0.025],
    [radius, x + 0.04],
  ]);

const wheel = (x: number, side: number, radius: number) =>
  rod(radius, radius, 0.1, 28)
    .rotateX(Math.PI / 2)
    .translate(x, radius, side * 0.29);

const hub = (x: number, side: number, radius: number) =>
  rod(radius * 0.72, radius * 0.72, 0.04, 28)
    .rotateX(Math.PI / 2)
    .translate(x, radius, side * 0.33);

function cabRoof(): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(-0.36, 0);
  shape.quadraticCurveTo(0, 0.24, 0.36, 0);
  shape.lineTo(0.36, -0.05);
  shape.quadraticCurveTo(0, 0.12, -0.36, -0.05);
  return new ExtrudeGeometry(shape, {
    depth: 0.6,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    curveSegments: 16,
  })
    .rotateY(Math.PI / 2)
    .translate(-0.83, 1.24, 0);
}

function cowcatcher(): BufferGeometry {
  const wedge = box(0.34, 0.3, 0.66, 0);
  const corners = wedge.getAttribute("position");
  for (let i = 0; i < corners.count; i++)
    if (corners.getX(i) > 0) {
      corners.setZ(i, corners.getZ(i) * 0.25);
      if (corners.getY(i) > 0) corners.setY(i, -0.07);
    }
  const flat = wedge.toNonIndexed();
  flat.computeVertexNormals();
  return flat.translate(1.03, 0.2, 0);
}

const BODY = merge(
  alongBoiler([
    [0, -0.3],
    [0.35, -0.3],
    [0.35, 0],
    [0.29, 0.6],
    [0, 0.6],
  ]),
  // Cab: a low front and sides, and posts under the roof.
  box(0.5, 0.5, 0.68).translate(-0.52, 0.68, 0),
  ...SIDES.flatMap((side) =>
    [-0.72, -0.32].map((x) =>
      box(0.08, 0.4, 0.08, 0.02).translate(x, 1.06, side * 0.3),
    ),
  ),
  cabRoof(),
  // Tender
  box(0.4, 0.5, 0.68).translate(-1, 0.6, 0),
  ...SIDES.flatMap((side) => DRIVERS.map((x) => hub(x, side, 0.27))),
);

const DARK = merge(
  box(1.75, 0.12, 0.7, 0.03).translate(0.12, 0.45, 0),
  box(0.5, 0.12, 0.6, 0.03).translate(-0.95, 0.34, 0),
  // Smokebox
  alongBoiler([
    [0.27, 0.58],
    [0.33, 0.6],
    [0.33, 0.88],
    [0.28, 0.93],
    [0, 0.95],
  ]),
  // Funnel
  turned([
    [0.13, 0],
    [0.1, 0.12],
    [0.12, 0.2],
    [0.2, 0.36],
  ]).translate(0.75, 1.02, 0),
  rod(0.17, 0.17, 0.02).translate(0.75, 1.38, 0),
  cowcatcher(),
  // Coal
  box(0.3, 0.2, 0.54, 0.09).translate(-1, 0.86, 0),
  ...SIDES.flatMap((side) => [
    ...DRIVERS.map((x) => wheel(x, side, 0.27)),
    wheel(0.78, side, 0.16),
    wheel(-1, side, 0.17),
  ]),
);

const TRIM = merge(
  band(0.02, 0.35),
  band(0.36, 0.315),
  // Steam dome
  turned([
    [0.17, 0],
    [0.15, 0.06],
    [0.15, 0.14],
    [0.11, 0.22],
    [0, 0.25],
  ]).translate(0.2, 1.05, 0),
  // Funnel rim
  turned([
    [0.17, 0.34],
    [0.21, 0.34],
    [0.23, 0.37],
    [0.21, 0.4],
    [0.17, 0.4],
    [0.17, 0.34],
  ]).translate(0.75, 1, 0),
  // Headlamp
  rod(0.11, 0.11, 0.1)
    .rotateZ(Math.PI / 2)
    .translate(0.97, AXIS + 0.06, 0),
  // Coupling rods
  ...SIDES.map((side) =>
    box(0.7, 0.07, 0.04, 0.015).translate(0.08, 0.22, side * 0.365),
  ),
);

/** A steam engine facing +x, with its wheels on y = 0. */
export function Engine({ color }: { color: string }) {
  return (
    <group>
      <Part geometry={BODY} material={paint(color)} />
      <Part geometry={DARK} material={IRON} />
      <Part geometry={TRIM} material={BRASS} />
    </group>
  );
}
