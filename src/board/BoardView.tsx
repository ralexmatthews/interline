import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { isBotTurn } from "../app/store.ts";
import { tokensFor } from "../app/tokens.ts";
import { gameStore, useGame, useTrip } from "../app/useGame.ts";
import { goalsFor, viewerOf } from "../app/view.ts";
import type { TrackId } from "../data/railMap.ts";
import {
  boardOf,
  findOffer,
  legalActions,
  type GameState,
} from "../engine/index.ts";
import { WATER } from "../ui/colors.ts";
import { Camera } from "./Camera.tsx";
import { Cities } from "./Cities.tsx";
import { CityCargo } from "./CityCargo.tsx";
import { FIELD_OF_VIEW } from "./frame.ts";
import { labelSpots, pickAt, trainSpot, type Point } from "./geometry.ts";
import { Land } from "./Land.tsx";
import { Markers } from "./Markers.tsx";
import { Regions } from "./Regions.tsx";
import { RouteLine } from "./RouteLine.tsx";
import { SCALE, toMap } from "./space.ts";
import { TokenDriver, Tokens, type Draw } from "./Tokens.tsx";
import { Tracks } from "./Tracks.tsx";
import { Trains } from "./Trains.tsx";

/** How near a tap must be, in screen pixels. */
const TAP_PX = 26;
/** Moving further than this while pressing is a pan. */
const DRAG_PX = 8;
const SEEN = 2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);

/** Tracks a person can place during setup. */
function openTracks(game: GameState): ReadonlySet<TrackId> {
  if (game.phase.kind !== "starterTrack" || isBotTurn(game)) return new Set();
  return new Set(
    legalActions(game).flatMap((action) =>
      action.type === "placeStarter" ? [action.track] : [],
    ),
  );
}

/** What a person should see as their turn begins. */
function startOf(game: GameState): Point[] {
  const board = boardOf(game);
  const player = game.players[game.current]!;
  if (game.phase.kind === "turn")
    return [trainSpot(board, player.trains[0]!.position)];
  if (game.phase.kind === "starterTrack")
    return [board.cities.get(player.home!)!];
  return [...board.cities.values()];
}

function turnName(game: GameState): string | null {
  if (isBotTurn(game)) return null;
  return `${game.phase.kind} ${game.round} ${game.current}`;
}

function Sun() {
  const size = window.innerWidth < 800 ? 2048 : 4096;
  return (
    <>
      <hemisphereLight args={["#ffffff", "#9aa88f", 1.7]} />
      <directionalLight
        position={[-30, 50, -22]}
        color="#fff3dd"
        intensity={2.2}
        castShadow
        shadow-mapSize={[size, size]}
      >
        <orthographicCamera
          attach="shadow-camera"
          args={[-55, 55, 40, -40, 1, 130]}
        />
      </directionalLight>
    </>
  );
}

export function BoardView({ game }: { game: GameState }) {
  const board = boardOf(game);
  const train = useGame((s) => s.train);
  const selection = useGame((s) => s.selection);
  const routeChoice = useGame((s) => s.routeChoice);
  const flags = useGame((s) => s.flags);
  const trip = useTrip();
  const drawRef: Draw = useRef(null);
  const labels = useMemo(() => labelSpots(board), [board]);
  const open = useMemo(() => openTracks(game), [game]);
  const viewer = viewerOf(game);
  const goals = useMemo(() => goalsFor(game, viewer), [game, viewer]);
  const flag = flags[viewer] ?? null;
  const flagged =
    flag === null ? null : (findOffer(game, flag)?.ticket ?? null);
  const tokens = useMemo(
    () => tokensFor(game, { selection, train, routeChoice }, trip),
    [game, selection, train, routeChoice, trip],
  );
  const turn = turnName(game);
  const start = startOf(game);
  const playing = game.phase.kind === "turn" && !isBotTurn(game);
  const played = playing ? game.players[game.current]!.trains[train] : null;
  const follow = played ? trainSpot(board, played.position) : null;

  const tap = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > DRAG_PX) return;
    const { x, y } = toMap(event.point.x, event.point.z);
    const { clientHeight } = event.nativeEvent.target as HTMLElement;
    const radius = (TAP_PX * SEEN * event.distance) / clientHeight / SCALE;
    gameStore.getState().openSheet(null);
    gameStore.getState().select(pickAt(board, x, y, radius));
  };

  return (
    <div className="board">
      <Canvas
        frameloop="demand"
        flat
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ stencil: true }}
        camera={{ fov: FIELD_OF_VIEW, near: 4, far: 900 }}
        style={{ touchAction: "none" }}
      >
        <color attach="background" args={[WATER]} />
        <Sun />
        <mesh rotation-x={-Math.PI / 2} onClick={tap} visible={false}>
          <planeGeometry args={[400, 400]} />
        </mesh>
        <Land />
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
          open={open}
          selected={selection?.kind === "track" ? selection.track : null}
        />
        <Cities
          board={board}
          game={game}
          labels={labels}
          selected={selection?.kind === "city" ? selection.city : null}
        />
        <CityCargo board={board} orders={game.orders} labels={labels} />
        <Markers
          board={board}
          goals={goals}
          flagged={flagged}
          viewer={game.players[viewer]!.id}
        />
        <Trains board={board} game={game} selected={train} />
        <Camera board={board} turn={turn} start={start} follow={follow} />
        <TokenDriver drawRef={drawRef} />
      </Canvas>
      <Tokens
        board={board}
        game={game}
        tokens={tokens}
        goals={goals}
        flagged={flagged}
        viewer={viewer}
        drawRef={drawRef}
      />
    </div>
  );
}
