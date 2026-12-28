import { MapControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
  useCallback,
  useEffect,
  useRef,
  type ComponentRef,
  type RefObject,
} from "react";
import { MathUtils, Vector3 } from "three";
import { SPOTS, type Point } from "../data/highwayMap.ts";
import {
  dayView,
  frame,
  hasRoom,
  inSight,
  MARGIN,
  shiftFor,
  TILT,
  type Covered,
} from "./frame.ts";
import { boundsOf } from "./geometry.ts";
import { looks } from "./look.ts";
import { settle, type DrawnTrucks, type Moving } from "./motion.ts";
import { nearest } from "./size.ts";
import { SCALE, toMap, toWorld } from "./space.ts";

/** Bigger is faster. */
const GLIDE = 6;
/** How long it takes to get right over a truck that sets off, in seconds. */
const CATCH_UP = 0.45;

const BOARD = boundsOf(SPOTS.values());
const CORNERS = [
  { x: BOARD.x0, y: BOARD.y0 },
  { x: BOARD.x1, y: BOARD.y1 },
];

/** How far the plates at the bottom reach into the view, past the room that
 * `frame` leaves there anyway. */
function underPlates(height: number): number {
  const plates = [...document.querySelectorAll(".bottom :is(.plate, .do)")];
  const top = Math.min(
    height,
    ...plates.map((plate) => plate.getBoundingClientRect().top),
  );
  return Math.max(0, height - top - MARGIN.y + TAG_ROOM);
}
/** For the tag on a place, in pixels. */
const TAG_ROOM = 40;

type View = { target: Vector3; distance: number };

/** The camera rides along with a truck. */
type Ride = {
  seat: number;
  /** From right over the truck to where the camera looks, in map units. */
  x: Moving;
  y: Moving;
  /** Where the camera looked after the last frame. */
  last: Point;
  /** To zoom to on the way. */
  distance: number | null;
};

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Looks down at a slant. Glides to `start` when `turn` changes. */
export function Camera(props: {
  /** Names the person and turn. Null leaves the camera alone. */
  turn: string | null;
  start: readonly Point[];
  /** Where the truck to ride along with is in the game. */
  follow: Point | null;
  /** Whose truck that is. */
  seat: number;
  /** Where the trucks are on the board. */
  drawn: RefObject<DrawnTrucks>;
  covered: Covered;
  /** Nobody presses anything here, so trucks need no room around them. */
  watching: boolean;
}) {
  const { turn, start, follow, seat, drawn, covered, watching } = props;
  const controls = useRef<ComponentRef<typeof MapControls>>(null);
  /** Where the camera glides to. Never while it rides along. */
  const goal = useRef<View | null>(null);
  const ride = useRef<Ride | null>(null);
  /** The player looked elsewhere during a drive, so the rest of it goes on
   * without the camera. */
  const letGo = useRef(false);
  /** How far away the camera was before it was asked to show something. */
  const before = useRef<number | null>(null);
  /** The whole view before that, to go back to. */
  const origin = useRef<View | null>(null);
  /** How far away it was put last. */
  const height = useRef(0);
  /** The turn last shown. Null until the camera is first placed. */
  const placed = useRef<string | null>(null);
  const pressed = useRef(false);
  /** Where the camera was last put from here, which can be past the edge. */
  const put = useRef(new Vector3());
  /** The camera is being moved from here, not by the player. */
  const gliding = useRef(false);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  const move = useCallback(
    ({ target, distance }: View) => {
      controls.current!.target.copy(target);
      camera.position.set(
        target.x,
        distance * Math.cos(TILT),
        target.z + distance * Math.sin(TILT),
      );
      gliding.current = true;
      controls.current!.update();
      gliding.current = false;
      put.current.copy(target);
      height.current = camera.position.distanceTo(controls.current!.target);
      invalidate();
    },
    [camera, invalidate],
  );

  const glideTo = useCallback(
    (view: View) => {
      if (ride.current) letGo.current = true;
      ride.current = null;
      if (calm()) move(view);
      else goal.current = view;
      invalidate();
    },
    [move, invalidate],
  );

  const show = useCallback(
    (points: readonly Point[], keepZoom: boolean) => {
      const { center, distance } = frame(points, size, {
        right: covered.right,
        bottom: Math.max(covered.bottom, underPlates(size.height)),
      });
      const now = camera.position.distanceTo(controls.current!.target);
      glideTo({
        target: new Vector3(...toWorld(center)),
        distance: keepZoom ? Math.min(now, dayView(size)) : distance,
      });
    },
    [camera, covered, glideTo, size],
  );

  const onScreen = useCallback(
    (point: Point): Point => {
      camera.updateMatrixWorld();
      const { x, y } = new Vector3(...toWorld(point)).project(camera);
      return {
        x: ((x + 1) / 2) * size.width,
        y: ((1 - y) / 2) * size.height,
      };
    },
    [camera, size],
  );

  const coveredBefore = useRef(covered);
  const isFine = useCallback(
    (point: Point): boolean =>
      watching
        ? // From a ref, as a sheet that opens is no reason to move to the truck.
          inSight(onScreen(point), size, coveredBefore.current)
        : hasRoom(onScreen(point), size),
    [onScreen, size, watching],
  );

  // What was in the middle stays there when a sheet opens or closes.
  useEffect(() => {
    const right = covered.right - coveredBefore.current.right;
    const bottom = covered.bottom - coveredBefore.current.bottom;
    coveredBefore.current = covered;
    if (right === 0 && bottom === 0) return;
    const now = goal.current ?? {
      target: controls.current!.target.clone(),
      distance: camera.position.distanceTo(controls.current!.target),
    };
    const { x, y } = shiftFor({ right, bottom }, now.distance, size);
    if (ride.current) {
      // What is right over the truck has changed, and the camera eases there.
      ride.current.x.at -= x;
      ride.current.y.at -= y;
      return invalidate();
    }
    const target = now.target.clone();
    target.x += x * SCALE;
    target.z += y * SCALE;
    glideTo({ target, distance: now.distance });
  }, [covered, camera, glideTo, invalidate, size]);

  /** What the camera looks at to have a place in the middle of what is free. */
  const over = useCallback(
    ({ x, y }: Point, distance: number): Point => {
      const shift = shiftFor(coveredBefore.current, distance, size);
      return { x: x + shift.x, y: y + shift.y };
    },
    [size],
  );

  const followX = follow?.x;
  const followY = follow?.y;
  const followed = useRef<(Point & { seat: number }) | null>(null);
  useEffect(() => {
    const last = followed.current;
    if (followX === undefined || followY === undefined) {
      followed.current = null;
      return;
    }
    const spot = { x: followX, y: followY };
    followed.current = { ...spot, seat };
    if (placed.current === null || pressed.current || letGo.current) return;
    if (watching || calm()) {
      if (isFine(spot)) return;
    } else {
      // Whoever's turn begins is shown by `start`.
      const drove =
        last?.seat === seat && (last.x !== followX || last.y !== followY);
      if (!drove) return;
    }
    const { target } = controls.current!;
    const now = camera.position.distanceTo(target);
    if (calm()) {
      const { x, y } = over(spot, now);
      return glideTo({
        target: new Vector3(...toWorld({ x, y })),
        distance: now,
      });
    }
    if (ride.current?.seat === seat) return;
    const truck = drawn.current.get(seat);
    if (!truck) return;
    const at = toMap(target.x, target.z);
    const middle = over(truck, now);
    // Back from showing something far away, such as where a job goes.
    const back = Math.min(before.current ?? now, dayView(size));
    ride.current = {
      seat,
      x: { at: at.x - middle.x, speed: 0 },
      y: { at: at.y - middle.y, speed: 0 },
      last: at,
      distance: before.current !== null && back < now ? back : null,
    };
    goal.current = null;
    before.current = null;
    invalidate();
  }, [
    followX,
    followY,
    seat,
    camera,
    drawn,
    glideTo,
    invalidate,
    isFine,
    over,
    size,
    watching,
  ]);

  useEffect(() => {
    controls.current!.maxDistance = frame(CORNERS, size).distance * 1.2;
  }, [size]);

  useEffect(() => {
    if (placed.current === (turn ?? "")) return;
    if (placed.current === null) {
      const { center, distance } = frame(start, size, covered);
      move({
        target: new Vector3(...toWorld(center)),
        distance: start.length === 1 ? dayView(size) : distance,
      });
    } else if (turn !== null && !start.every(isFine))
      show(start, start.length === 1);
    if (turn !== null || placed.current === null) placed.current = turn ?? "";
  }, [turn, start, size, covered, move, isFine, show]);

  useEffect(
    () =>
      looks.subscribe(({ points }) => {
        if (!points) return;
        if (points === "back") {
          if (origin.current) glideTo(origin.current);
          origin.current = null;
          return;
        }
        const { target } = controls.current!;
        const distance = camera.position.distanceTo(target);
        before.current ??= distance;
        origin.current = { target: target.clone(), distance };
        show(points, false);
      }),
    [camera, glideTo, show],
  );

  /** Moves the camera as the truck does, while it gets right over it. */
  const goAlong = (going: Ride, delta: number): void => {
    const { target } = controls.current!;
    const truck = drawn.current.get(going.seat);
    if (!truck) {
      ride.current = null;
      return;
    }
    // The player may have zoomed, which also moves the view.
    const at = toMap(target.x, target.z);
    going.x.at += at.x - going.last.x;
    going.y.at += at.y - going.last.y;
    going.x = settle(going.x, CATCH_UP, delta);
    going.y = settle(going.y, CATCH_UP, delta);
    let distance = camera.position.distanceTo(target);
    if (going.distance !== null) {
      const step = 1 - Math.exp(-GLIDE * delta);
      distance = MathUtils.lerp(distance, going.distance, step);
      if (Math.abs(distance - going.distance) < 0.1) going.distance = null;
    }
    const { x, y } = over(truck, distance);
    const there =
      !truck.moving &&
      going.distance === null &&
      Math.hypot(going.x.at, going.y.at) < 0.1;
    const look = there ? { x, y } : { x: x + going.x.at, y: y + going.y.at };
    move({ target: new Vector3(...toWorld(look)), distance });
    going.last = toMap(target.x, target.z);
    if (there) ride.current = null;
  };

  useFrame((_, delta) => {
    if (letGo.current && !drawn.current.get(seat)?.moving)
      letGo.current = false;
    if (ride.current) return goAlong(ride.current, Math.min(delta, 0.05));
    const to = goal.current;
    if (!to) return;
    const { target, minDistance, maxDistance } = controls.current!;
    const step = 1 - Math.exp(-GLIDE * Math.min(delta, 0.05));
    // The controls go no further, and a glide that cannot arrive never ends.
    const away = MathUtils.clamp(to.distance, minDistance, maxDistance);
    const distance = MathUtils.lerp(
      camera.position.distanceTo(target),
      away,
      step,
    );
    const near =
      target.distanceTo(to.target) < 0.05 && Math.abs(distance - away) < 0.1;
    if (near) goal.current = null;
    move(
      near ? to : { target: target.clone().lerp(to.target, step), distance },
    );
  }, -2);

  // These must not change between draws: new ones reset the controls mid-drag.
  const press = useCallback(() => {
    pressed.current = true;
  }, []);
  const release = useCallback(() => {
    pressed.current = false;
  }, []);
  const change = useCallback(() => {
    // A glide may go past the edge, to show a place beside a sheet. Stopping it
    // there would keep it from arriving, and the board would never rest.
    if (gliding.current) return;
    if (pressed.current) {
      goal.current = null;
      const { target, object } = controls.current!;
      const now = object.position.distanceTo(target);
      const zoomed = Math.abs(now - height.current) > 0.01;
      height.current = now;
      if (zoomed) {
        before.current = null;
        if (ride.current) ride.current.distance = null;
      } else if (ride.current) {
        ride.current = null;
        letGo.current = true;
      }
    }
    // Keeps the middle of the view on the board, or as near as it was put.
    const { target, object } = controls.current!;
    const { x0, y0, x1, y1 } = BOARD;
    const [left, , top] = toWorld({ x: x0, y: y0 });
    const [right, , bottom] = toWorld({ x: x1, y: y1 });
    const from = put.current;
    const x = MathUtils.clamp(
      target.x,
      Math.min(left, from.x),
      Math.max(right, from.x),
    );
    const z = MathUtils.clamp(
      target.z,
      Math.min(top, from.z),
      Math.max(bottom, from.z),
    );
    object.position.x += x - target.x;
    object.position.z += z - target.z;
    target.x = x;
    target.z = z;
  }, []);

  return (
    <MapControls
      ref={controls}
      makeDefault
      enableRotate={false}
      minDistance={nearest(size.height)}
      zoomToCursor
      onStart={press}
      onEnd={release}
      onChange={change}
    />
  );
}
