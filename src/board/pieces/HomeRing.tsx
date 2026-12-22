import { ExtrudeGeometry, Shape } from "three";
import { merge, paint, PALE, Part, rod, turned } from "./parts.tsx";

const WIDTH = 0.32;
/** Just over the rails, which run in under the ring. */
const HEIGHT = 0.24;

function pennant() {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.55, -0.2);
  shape.lineTo(0, -0.4);
  return new ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
}

function ring(inner: number) {
  const outer = inner + WIDTH;
  const middle = inner + WIDTH / 2;
  // At the back left, so the pennant never stands in front of the city.
  const x = -middle * Math.SQRT1_2;
  return {
    band: merge(
      turned(
        [
          [outer, 0],
          [outer, HEIGHT - 0.05],
          [outer - 0.05, HEIGHT],
          [inner + 0.05, HEIGHT],
          [inner, HEIGHT - 0.05],
          [inner, 0],
        ],
        56,
      ),
      pennant().rotateX(-0.6).translate(x, 1.1, x),
    ),
    inlay: merge(
      turned(
        [
          [middle + 0.035, HEIGHT + 0.004],
          [middle - 0.035, HEIGHT + 0.004],
        ],
        56,
      ),
      rod(0.045, 0.045, 1.12, 12).translate(x, 0.56, x),
    ),
  };
}

const TOWN = ring(0.52);
const CAPITAL = ring(0.72);

/** Marks a player's home city, round its disc. */
export function HomeRing(props: { color: string; capital: boolean }) {
  const { band, inlay } = props.capital ? CAPITAL : TOWN;
  return (
    <group>
      <Part geometry={band} material={paint(props.color)} />
      <Part geometry={inlay} material={PALE} />
    </group>
  );
}
