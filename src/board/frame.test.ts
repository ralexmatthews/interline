import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { SPOTS, spotAt } from "../data/highwayMap.ts";
import { FIELD_OF_VIEW, frame, TILT, type Covered } from "./frame.ts";
import { toWorld } from "./space.ts";

const DESK = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const everywhere = [...SPOTS.values()];
const trip = [spotAt("Seattle"), spotAt("Miami")];

/** Where points land on the screen, using the same camera as the board. */
function project(points: typeof trip, screen: typeof DESK, covered?: Covered) {
  const { center, distance } = frame(points, screen, covered);
  const [x, , z] = toWorld(center);
  const { width, height } = screen;
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, width / height, 4, 900);
  camera.position.set(
    x,
    distance * Math.cos(TILT),
    z + distance * Math.sin(TILT),
  );
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld();
  return points.map((point) => {
    const at = new Vector3(...toWorld(point)).project(camera);
    return { x: ((at.x + 1) / 2) * width, y: ((1 - at.y) / 2) * height };
  });
}

describe("framing", () => {
  it.each([
    ["the whole map on a desktop", everywhere, DESK, { right: 0, bottom: 0 }],
    ["the whole map on a phone", everywhere, PHONE, { right: 0, bottom: 0 }],
    ["a trip beside a sheet", trip, DESK, { right: 412, bottom: 0 }],
    ["a trip above a sheet", trip, PHONE, { right: 0, bottom: 439 }],
  ])("shows %s", (_what, points, screen, covered) => {
    for (const { x, y } of project(points, screen, covered)) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(screen.width - covered.right);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(screen.height - covered.bottom);
    }
  });
});
