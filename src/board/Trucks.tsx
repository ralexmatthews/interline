import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { MathUtils, type Group, type Mesh } from "three";
import { spotAt, type Point, type SpotId } from "../data/highwayMap.ts";
import type { GameState } from "../engine/index.ts";
import { ACCENT, playerColor } from "../ui/colors.ts";
import { lineBetween } from "./geometry.ts";
import {
  lastPart,
  lengthOf,
  settle,
  straighten,
  type Drawn,
  type DrawnTrucks,
  type Moving,
} from "./motion.ts";
import { Semi, TRAILER_LENGTH } from "./pieces/Semi.tsx";
import { LAYER, SCALE, toWorld } from "./space.ts";

/** How far trucks drive behind the game, in seconds. Dots come one at a time,
 * and this makes one smooth drive of them. */
const DRIVE = 0.25;
/** How fast they turn. Bigger is faster. */
const TURN = 14;
const ON_ROAD = 0.13;
/** Trucks are drawn to one size on the map, like the names. */
const SIZE = 0.48;
/** How long a trailer is on the map. */
const TRAILER = (TRAILER_LENGTH * SIZE) / SCALE;
/** The furthest a trailer bends, in radians, so a truck that turns around does
 * not drive into it. */
const MOST_BEND = 1.1;
/** Rings shrink less than the map does, so trucks can always be found. They
 * have their full size from `RING_FROM` above the board. */
const RING = 0.74;
const RING_FROM = 52;
const SMALLEST_RING = 0.62;
/** Inner and outer radius, and how many sides. */
const BOLD: [number, number, number] = [1.15, 1.5, 56];
const THIN: [number, number, number] = [0.98, 1.16, 48];
/** How far apart trucks on one spot stand, in map units. */
const APART = 6;
const BEATS = 3;
const BEAT_SECONDS = 0.7;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Around every truck, in its owner's color. The one to play has a bold yellow
 * ring that beats a few times, then rests. */
function Ring({ color, active }: { color: string; active: boolean }) {
  const ring = useRef<Mesh>(null);
  const beaten = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  useFrame(({ camera }, delta) => {
    const size = Math.max(
      SMALLEST_RING,
      RING * (camera.position.y / RING_FROM) ** 0.8,
    );
    ring.current!.scale.setScalar(size);
    const total = BEATS * BEAT_SECONDS;
    if (!active) beaten.current = 0;
    if (!active || beaten.current >= total || calm()) return;
    beaten.current = Math.min(total, beaten.current + Math.min(delta, 0.05));
    const swell = Math.sin((beaten.current / BEAT_SECONDS) * Math.PI) ** 2;
    ring.current!.scale.setScalar(size * (1 + 0.22 * swell));
    invalidate();
  });
  return (
    <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={LAYER.truckRing}>
      <ringGeometry args={active ? BOLD : THIN} />
      <meshBasicMaterial color={active ? ACCENT : color} toneMapped={false} />
    </mesh>
  );
}

/** The road from one place to the next, without where it starts. */
function roadTo(from: SpotId, to: SpotId, end: Point): Point[] {
  if (!spotAt(from).next.includes(to)) return [end];
  return [...lineBetween(from, to).slice(1, -1), end];
}

function Truck(props: {
  spot: SpotId;
  /** Next to the spot when others are there too. */
  at: Point;
  color: string;
  active: boolean;
  loaded: boolean;
  /** Has the longer truck. */
  sleeper: boolean;
  /** Keeps track of where it is drawn. */
  onMove: (now: Drawn) => void;
}) {
  const { spot, at, color, active, loaded, sleeper, onMove } = props;
  const group = useRef<Group>(null);
  const body = useRef<Group>(null);
  /** Only there while loaded. Its rotation is how far it is bent. */
  const trailer = useRef<Group>(null);
  /** The road still to drive, from where the truck is drawn. */
  const road = useRef<Point[]>([]);
  const left = useRef<Moving>({ at: 0, speed: 0 });
  const facing = useRef(0);
  const last = useRef<SpotId | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  const { x, y } = at;
  useEffect(() => {
    const goal = { x, y };
    const end = road.current.at(-1);
    if (last.current === null || !end) {
      road.current = [goal];
      group.current!.position.set(...toWorld(goal));
      onMove({ ...goal, moving: false });
    } else if (end.x !== x || end.y !== y) {
      const more = roadTo(last.current, spot, goal);
      road.current.push(...more);
      left.current.at += lengthOf([end, ...more]);
    }
    last.current = spot;
    invalidate();
  }, [spot, x, y, invalidate, onMove]);
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05);
    const { rotation } = body.current!;
    const before = left.current.at;
    const driving = before > 0;
    if (driving) {
      const next = settle(left.current, DRIVE, step);
      const there = calm() || next.at < 0.1;
      left.current = there ? { at: 0, speed: 0 } : next;
      road.current = lastPart(road.current, left.current.at);
      const [now, ahead] = road.current;
      if (ahead)
        facing.current = -Math.atan2(ahead.y - now!.y, ahead.x - now!.x);
      group.current!.position.set(...toWorld(now!));
      onMove({ x: now!.x, y: now!.y, moving: !there });
    }
    const off = MathUtils.euclideanModulo(
      facing.current - rotation.y + Math.PI,
      2 * Math.PI,
    );
    const turn = off - Math.PI;
    if (!driving && Math.abs(turn) < 1e-3) return;
    const turned = turn * (calm() ? 1 : 1 - Math.exp(-TURN * step));
    rotation.y += turned;
    if (trailer.current) {
      // It keeps its own direction as the truck turns, until it is pulled.
      const { rotation: bent } = trailer.current;
      const bend = MathUtils.clamp(bent.y - turned, -MOST_BEND, MOST_BEND);
      bent.y = straighten(bend, (before - left.current.at) / TRAILER);
    }
    invalidate();
    // Before the camera, which goes along.
  }, -3);
  return (
    <group ref={group}>
      <Ring color={color} active={active} />
      <group ref={body} position-y={ON_ROAD} scale={SIZE}>
        <Semi
          color={color}
          loaded={loaded}
          sleeper={sleeper}
          trailer={trailer}
        />
      </group>
    </group>
  );
}

/** Where each truck is drawn, by seat. Null before it is on the board. */
export function truckSpots({ players }: GameState): (Point | null)[] {
  return players.map(({ at }, seat) => {
    if (at === null) return null;
    const { x, y } = spotAt(at);
    const here = players.flatMap((p, i) => (p.at === at ? [i] : []));
    if (here.length === 1) return { x, y };
    const turn = (2 * Math.PI * here.indexOf(seat)) / here.length;
    return { x: x + Math.cos(turn) * APART, y: y + Math.sin(turn) * APART };
  });
}

export function Trucks(props: {
  game: GameState;
  drawn: RefObject<DrawnTrucks>;
}) {
  const { game, drawn } = props;
  const spots = useMemo(() => truckSpots(game), [game]);
  const count = game.players.length;
  const movers = useMemo(
    () =>
      Array.from({ length: count }, (_, seat) => (now: Drawn) => {
        drawn.current.set(seat, now);
      }),
    [count, drawn],
  );
  return game.players.map(({ id, at: spot, job, upgrades }, seat) => {
    const at = spots[seat];
    if (!at || spot === null) return null;
    return (
      <Truck
        key={id}
        spot={spot}
        at={at}
        onMove={movers[seat]!}
        color={playerColor(id)}
        active={game.phase.kind === "turn" && seat === game.current}
        loaded={job !== null}
        sleeper={upgrades.includes("sleeper")}
      />
    );
  });
}
