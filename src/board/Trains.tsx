import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Vector3, type Group } from "three";
import type { Board } from "../data/railMap.ts";
import type { GameState } from "../engine/index.ts";
import { INK, playerColor } from "../ui/colors.ts";
import { trainSpot, type Point } from "./geometry.ts";
import { Spot, Words } from "./shapes.tsx";
import { LAYER, toWorld } from "./space.ts";

const ORIGIN = { x: 500, y: 300 };
/** Bigger is faster. */
const SLIDE = 9;

function Train(props: {
  at: Point;
  color: string;
  mark: string;
  active: boolean;
}) {
  const { at, color, mark, active } = props;
  const group = useRef<Group>(null);
  const goal = useRef(new Vector3());
  const placed = useRef(false);
  const invalidate = useThree((s) => s.invalidate);
  const { x, y } = at;
  useEffect(() => {
    goal.current.set(...toWorld({ x, y }));
    if (!placed.current) group.current!.position.copy(goal.current);
    placed.current = true;
    invalidate();
  }, [x, y, invalidate]);
  useFrame((_, delta) => {
    const { position } = group.current!;
    if (position.equals(goal.current)) return;
    position.lerp(goal.current, 1 - Math.exp(-SLIDE * Math.min(delta, 0.05)));
    if (position.distanceTo(goal.current) < 0.002) position.copy(goal.current);
    invalidate();
  });
  return (
    <group ref={group}>
      <Spot
        at={ORIGIN}
        size={active ? 12.5 : 10.5}
        color={active ? INK : "#ffffff"}
        height={LAYER.train}
      />
      <Spot at={ORIGIN} size={9} color={color} height={LAYER.train + 0.002} />
      <Words
        text={mark}
        at={ORIGIN}
        size={mark.length > 1 ? 7 : 10}
        color="#ffffff"
        weight={800}
        height={LAYER.train + 0.004}
      />
    </group>
  );
}

export function Trains(props: {
  board: Board;
  game: GameState;
  selected: number;
}) {
  const { board, game, selected } = props;
  const all = game.players.flatMap((player, seat) =>
    player.trains.map((train, index) => ({
      player,
      seat,
      index,
      spot: trainSpot(board, train.position),
    })),
  );
  const initials = game.players.map(({ name }) => [...name][0]!.toUpperCase());
  const marks = initials.map((letter, seat) =>
    initials.indexOf(letter) === initials.lastIndexOf(letter)
      ? letter
      : String(seat + 1),
  );
  return all.map(({ player, seat, index, spot }, i) => {
    const here = all.filter(
      (other) => other.spot.x === spot.x && other.spot.y === spot.y,
    );
    const place = here.indexOf(all[i]!) - (here.length - 1) / 2;
    const initial = marks[seat]!;
    return (
      <Train
        key={`${player.id} ${index}`}
        at={{ x: spot.x + place * 17, y: spot.y }}
        color={playerColor(player.id)}
        mark={player.trains.length > 1 ? `${initial}-${index + 1}` : initial}
        active={
          game.phase.kind === "turn" &&
          seat === game.current &&
          index === selected
        }
      />
    );
  });
}
