import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Vector3, type Group, type Mesh } from "three";
import { spotAt, type Point } from "../data/highwayMap.ts";
import type { GameState } from "../engine/index.ts";
import { ACCENT, playerColor } from "../ui/colors.ts";
import { Semi } from "./pieces/Semi.tsx";
import { LAYER, toWorld } from "./space.ts";

/** Bigger is faster. */
const SLIDE = 14;
const ON_ROAD = 0.13;
/** Trucks are drawn to one size on the map, like the names. */
const SIZE = 0.48;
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

function Truck(props: {
  at: Point;
  color: string;
  active: boolean;
  loaded: boolean;
}) {
  const { at, color, active, loaded } = props;
  const group = useRef<Group>(null);
  const body = useRef<Group>(null);
  const goal = useRef(new Vector3());
  const facing = useRef(0);
  const placed = useRef(false);
  const invalidate = useThree((s) => s.invalidate);
  const { x, y } = at;
  useEffect(() => {
    const { position } = group.current!;
    goal.current.set(...toWorld({ x, y }));
    if (placed.current) {
      const dx = goal.current.x - position.x;
      const dz = goal.current.z - position.z;
      if (Math.hypot(dx, dz) > 0.5) facing.current = -Math.atan2(dz, dx);
    } else position.copy(goal.current);
    placed.current = true;
    invalidate();
  }, [x, y, invalidate]);
  useFrame((_, delta) => {
    const { position } = group.current!;
    const { rotation } = body.current!;
    const full = 2 * Math.PI;
    const off = MathUtils.euclideanModulo(
      facing.current - rotation.y + Math.PI,
      full,
    );
    const turn = off - Math.PI;
    if (position.equals(goal.current) && Math.abs(turn) < 1e-3) return;
    const step = calm() ? 1 : 1 - Math.exp(-SLIDE * Math.min(delta, 0.05));
    rotation.y += turn * step;
    position.lerp(goal.current, step);
    if (position.distanceTo(goal.current) < 0.02) position.copy(goal.current);
    invalidate();
  });
  return (
    <group ref={group}>
      <Ring color={color} active={active} />
      <group ref={body} position-y={ON_ROAD} scale={SIZE}>
        {/* Loaded, the middle of the whole rig is on the spot. */}
        <group position-x={loaded ? 0.75 : 0}>
          <Semi color={color} loaded={loaded} />
        </group>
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

export function Trucks({ game }: { game: GameState }) {
  const spots = useMemo(() => truckSpots(game), [game]);
  return game.players.map(({ id, job }, seat) => {
    const at = spots[seat];
    if (!at) return null;
    return (
      <Truck
        key={id}
        at={at}
        color={playerColor(id)}
        active={game.phase.kind === "turn" && seat === game.current}
        loaded={job !== null}
      />
    );
  });
}
