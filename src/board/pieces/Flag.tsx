import { BoxGeometry, SphereGeometry } from "three";
import { BRASS, merge, paint, PALE, Part, rod, turned } from "./parts.tsx";

const TOP = 2.5;
const LENGTH = 1.5;
const HEIGHT = 1;

function swallowtail() {
  const cloth = new BoxGeometry(LENGTH, HEIGHT, 0.06, 20, 2, 1);
  const points = cloth.getAttribute("position");
  for (let i = 0; i < points.count; i++) {
    const along = points.getX(i) / LENGTH + 0.5;
    const down = 0.5 - points.getY(i) / HEIGHT;
    const notch = (1 - Math.abs(down * 2 - 1)) * 0.42 * along;
    points.setX(i, along * LENGTH - notch);
    points.setY(i, points.getY(i) - 0.08 * along);
    // The lower edge blows toward the camera, so the cloth is seen from above.
    points.setZ(
      i,
      points.getZ(i) + Math.sin(along * 6) * 0.09 + down * along * 0.55,
    );
  }
  cloth.computeVertexNormals();
  return cloth.translate(0.04, TOP - HEIGHT / 2 - 0.06, 0);
}

const CLOTH = swallowtail();
const POLE = merge(
  rod(0.06, 0.06, TOP, 14).translate(0, TOP / 2, 0),
  turned([
    [0, 0],
    [0.28, 0],
    [0.28, 0.07],
    [0.1, 0.16],
    [0, 0.16],
  ]),
);
const KNOB = new SphereGeometry(0.11, 18, 12).translate(0, TOP + 0.03, 0);

/** Marks where a ticket can be picked up. */
export function Flag({ color }: { color: string }) {
  return (
    <group>
      <Part geometry={POLE} material={PALE} />
      <Part geometry={KNOB} material={BRASS} />
      <Part geometry={CLOTH} material={paint(color, 0.5)} />
    </group>
  );
}
