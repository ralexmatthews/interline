import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { useMemo } from "react";
import { MathUtils } from "three";
import { isBotTurn } from "../app/store.ts";
import { gameStore, useGame, useTrip } from "../app/useGame.ts";
import type { CityId, TrackId } from "../data/railMap.ts";
import { boardOf, legalActions, type GameState } from "../engine/index.ts";
import { GROUND } from "../ui/colors.ts";
import { Camera, FIELD_OF_VIEW } from "./Camera.tsx";
import { Cities } from "./Cities.tsx";
import { labelSpots, pickAt } from "./geometry.ts";
import { Regions } from "./Regions.tsx";
import { RouteLine } from "./RouteLine.tsx";
import { SCALE, toMap } from "./space.ts";
import { Tracks } from "./Tracks.tsx";
import { Trains } from "./Trains.tsx";

/** How near a tap must be, in screen pixels. */
const TAP_PX = 24;
/** Moving further than this while pressing is a pan. */
const DRAG_PX = 8;

/** What a person can pick during setup. */
function openChoices(game: GameState) {
  const cities = new Set<CityId>();
  const tracks = new Set<TrackId>();
  if (game.phase.kind !== "turn" && !isBotTurn(game))
    for (const action of legalActions(game)) {
      if (action.type === "chooseHome") cities.add(action.city);
      if (action.type === "placeStarter") tracks.add(action.track);
    }
  return { cities, tracks };
}

function Scene({ game }: { game: GameState }) {
  const board = boardOf(game);
  const train = useGame((s) => s.train);
  const selection = useGame((s) => s.selection);
  const routeChoice = useGame((s) => s.routeChoice);
  const trip = useTrip();
  const labels = useMemo(() => labelSpots(board), [board]);
  const open = useMemo(() => openChoices(game), [game]);

  const tap = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > DRAG_PX) return;
    const { x, y } = toMap(event.point.x, event.point.z);
    const viewHeight = (event.nativeEvent.target as HTMLElement).clientHeight;
    const seen =
      2 *
      event.camera.position.y *
      Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));
    const radius = (TAP_PX * seen) / viewHeight / SCALE;
    gameStore.getState().select(pickAt(board, x, y, radius));
  };

  const city =
    selection?.kind === "city" || selection?.kind === "trip"
      ? selection.city
      : null;
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} onClick={tap}>
        <planeGeometry args={[80, 80]} />
        <meshBasicMaterial color={GROUND} toneMapped={false} />
      </mesh>
      <Regions board={board} labels={labels} />
      {trip && (
        <RouteLine
          board={board}
          route={trip.choices[routeChoice]}
          stops={trip.stops}
        />
      )}
      <Tracks
        board={board}
        game={game}
        open={open.tracks}
        selected={selection?.kind === "track" ? selection.track : null}
      />
      <Cities
        board={board}
        game={game}
        labels={labels}
        open={open.cities}
        selected={city}
      />
      <Trains board={board} game={game} selected={train} />
      <Camera board={board} />
    </>
  );
}

export function BoardView({ game }: { game: GameState }) {
  return (
    <Canvas
      frameloop="demand"
      flat
      dpr={[1, 2]}
      camera={{ fov: FIELD_OF_VIEW, near: 0.1, far: 100 }}
      style={{ touchAction: "none" }}
    >
      <color attach="background" args={[GROUND]} />
      <Scene game={game} />
    </Canvas>
  );
}
