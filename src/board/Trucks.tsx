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
const SIZE = 0.74;
/** Seen from further than this, trucks grow so they never get too small. */
const FULL_SIZE_FROM = 52;
/** How far apart trucks on one spot stand, in map units. */
const APART = 9;
const BEATS = 3;
const BEAT_SECONDS = 0.7;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Marks the truck to play. Beats a few times, then rests. */
function Ring() {
  const ring = useRef<Mesh>(null);
  const beaten = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  useFrame((_, delta) => {
    const total = BEATS * BEAT_SECONDS;
    if (beaten.current >= total || calm()) return;
    beaten.current = Math.min(total, beaten.current + Math.min(delta, 0.05));
    const swell = Math.sin((beaten.current / BEAT_SECONDS) * Math.PI) ** 2;
    ring.current!.scale.setScalar(1 + 0.22 * swell);
    invalidate();
  });
  return (
    <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={LAYER.truckRing}>
      <ringGeometry args={[1.15, 1.5, 56]} />
      <meshBasicMaterial color={ACCENT} toneMapped={false} />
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
  useFrame(({ camera }, delta) => {
    const { position, scale } = group.current!;
    const { rotation } = body.current!;
    scale.setScalar(
      SIZE * Math.max(1, camera.position.y / FULL_SIZE_FROM) ** 0.8,
    );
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
      {active && <Ring />}
      <group ref={body} position-y={ON_ROAD}>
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
