import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Vector3, type Group, type Mesh } from "three";
import { otherEnd, type Board } from "../data/railMap.ts";
import type { GameState, TrainPosition } from "../engine/index.ts";
import { ACCENT, playerColor } from "../ui/colors.ts";
import { trainSpots, type Point } from "./geometry.ts";
import { Engine } from "./pieces/Engine.tsx";
import { LAYER, PIECES, toWorld } from "./space.ts";

/** Bigger is faster. */
const SLIDE = 9;
const ON_RAILS = 0.2;
/** The current player's train is drawn a little bigger. */
const SIZE = { active: 1.2 * PIECES, other: PIECES };
const BEATS = 3;
const BEAT_SECONDS = 0.7;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Marks the train to play. Beats a few times, then rests. */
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
    <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={LAYER.trainRing}>
      <ringGeometry args={[1.3 * PIECES, 1.62 * PIECES, 56]} />
      <meshBasicMaterial color={ACCENT} toneMapped={false} />
    </mesh>
  );
}

function Train(props: {
  at: Point;
  /** Which way it is headed, if it is on a track. */
  heading: number | null;
  color: string;
  active: boolean;
}) {
  const { at, heading, color, active } = props;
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
    if (heading !== null) facing.current = heading;
    if (!placed.current) body.current!.rotation.y = facing.current;
    placed.current = true;
    invalidate();
  }, [x, y, heading, invalidate]);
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
    rotation.y += turn * Math.min(1, step * 2);
    position.lerp(goal.current, step);
    if (position.distanceTo(goal.current) < 0.02) position.copy(goal.current);
    invalidate();
  });
  return (
    <group ref={group}>
      {active && <Ring />}
      <group
        ref={body}
        position-y={ON_RAILS}
        scale={active ? SIZE.active : SIZE.other}
      >
        <Engine color={color} />
      </group>
    </group>
  );
}

function headingOf(board: Board, position: TrainPosition): number | null {
  if (position.at === "city") return null;
  const track = board.tracks.get(position.track)!;
  const to = board.cities.get(position.to)!;
  const from = board.cities.get(otherEnd(track, position.to))!;
  return -Math.atan2(to.y - from.y, to.x - from.x);
}

export function Trains(props: {
  board: Board;
  game: GameState;
  selected: number;
}) {
  const { board, game, selected } = props;
  const spots = useMemo(() => trainSpots(board, game.players), [board, game]);
  return game.players.flatMap((player, seat) =>
    player.trains.map(({ position }, index) => {
      const playing =
        game.phase.kind === "turn" &&
        seat === game.current &&
        player.bot === null;
      return (
        <Train
          key={`${player.id} ${index}`}
          at={spots[seat]![index]!}
          heading={headingOf(board, position)}
          color={playerColor(player.id)}
          active={playing && index === selected}
        />
      );
    }),
  );
}
