import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { isBotTurn } from "../app/table.ts";
import { legTo, tokensFor } from "../app/tokens.ts";
import { gameStore, useGame, usePlan, useViewer } from "../app/useGame.ts";
import { SPOTS, spotAt, type Point } from "../data/highwayMap.ts";
import type { GameState } from "../engine/index.ts";
import { WATER } from "../ui/colors.ts";
import { Camera } from "./Camera.tsx";
import { FIELD_OF_VIEW } from "./frame.ts";
import { pickAt } from "./geometry.ts";
import { labelAt, Labels } from "./Labels.tsx";
import { lookAt } from "./look.ts";
import { Land } from "./Land.tsx";
import type { DrawnTrucks } from "./motion.ts";
import { OverlayDriver } from "./overlay.tsx";
import { Roads } from "./Roads.tsx";
import { SCALE, toMap } from "./space.ts";
import { Tokens } from "./Tokens.tsx";
import { Trucks } from "./Trucks.tsx";

/** How near a tap must be, in screen pixels. */
const TAP_PX = 26;
/** Moving further than this while pressing is a pan. */
const DRAG_PX = 8;
const SEEN = 2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
/** Matches the stylesheet: sheets cover the bottom of narrow screens, and the
 * right of wide ones. */
const NARROW = 760;
const SHEET = { share: 0.52, width: 412 };
/** How wide the players' tickets on a big screen are, as in the stylesheet. */
const tickets = (): number =>
  16 + Math.min(430, Math.max(254, window.innerHeight * 0.27));

const EVERYTHING: readonly Point[] = [...SPOTS.values()];

/** Names the person and turn. Null while a bot plays. */
function turnName(game: GameState): string | null {
  return isBotTurn(game) ? null : `${game.day} ${game.current}`;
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
          args={[-60, 60, 45, -45, 1, 130]}
        />
      </directionalLight>
    </>
  );
}

function tap(event: ThreeEvent<MouseEvent>) {
  if (event.delta > DRAG_PX) return;
  const { addLeg, game, openSheet, planning, plans, select } =
    gameStore.getState();
  const element = event.nativeEvent.target as HTMLElement;
  const { left, top, height } = element.getBoundingClientRect();
  const { clientX, clientY } = event.nativeEvent;
  openSheet(null);
  const label = labelAt({ x: clientX - left, y: clientY - top });
  if (label?.look) return lookAt(label.look);
  const radius = (TAP_PX * SEEN * event.distance) / height / SCALE;
  const spot = pickAt(toMap(event.point.x, event.point.z), radius);
  const place = spot === null ? null : ({ kind: "spot", spot } as const);
  const selection = label?.selection ?? place;
  const leg =
    planning && game && selection?.kind === "spot"
      ? legTo(game, plans[game.current]!, selection.spot)
      : null;
  if (leg) addLeg(leg);
  else select(selection);
}

/** `everyone` is for a big screen: the whole map, or wherever it was moved to,
 * and it keeps up with whoever is driving. */
export function BoardView({
  game,
  everyone = false,
}: {
  game: GameState;
  everyone?: boolean;
}) {
  const selection = useGame((s) => s.selection);
  const sheet = useGame((s) => s.sheet);
  const planning = useGame((s) => s.planning);
  const plan = usePlan();
  const seat = useViewer();
  const player = game.players[seat]!;
  const tokens = useMemo(
    // The shop has its own buttons, and little of the map shows then.
    () => (sheet === "shop" ? [] : tokensFor(game, selection, plan, planning)),
    [game, selection, plan, planning, sheet],
  );
  useEffect(() => {
    if (selection?.kind !== "trip") return;
    lookAt([spotAt(selection.from), spotAt(selection.to)]);
  }, [selection]);
  const route = useMemo(
    () =>
      player.at && plan.length > 0
        ? [player.at, ...plan.map(({ spot }) => spot)]
        : [],
    [player.at, plan],
  );
  const follows = everyone || !isBotTurn(game);
  const truck =
    game.phase.kind === "turn" && follows ? spotAt(player.at!) : null;
  const drawn = useRef<DrawnTrucks>(new Map());
  const covered = useMemo(() => {
    const narrow = window.innerWidth <= NARROW;
    if (everyone)
      return narrow
        ? { right: 0, bottom: 8 + window.innerHeight * 0.36 }
        : { right: tickets(), bottom: 0 };
    if (!sheet) return { right: 0, bottom: 0 };
    return narrow
      ? { right: 0, bottom: window.innerHeight * SHEET.share }
      : { right: SHEET.width, bottom: 0 };
  }, [everyone, sheet]);

  return (
    <div className="board">
      <Canvas
        frameloop="demand"
        flat
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: FIELD_OF_VIEW, near: 4, far: 900 }}
        style={{ touchAction: "none" }}
      >
        <color attach="background" args={[WATER]} />
        <Sun />
        <mesh rotation-x={-Math.PI / 2} onClick={tap} visible={false}>
          <planeGeometry args={[400, 400]} />
        </mesh>
        <Land />
        <Roads
          owners={game.owners}
          selected={selection?.kind === "highway" ? selection.highway : null}
          route={route}
        />
        <Trucks game={game} drawn={drawn} />
        <Camera
          turn={turnName(game)}
          start={truck && !everyone ? [truck] : EVERYTHING}
          follow={truck}
          seat={game.current}
          drawn={drawn}
          covered={covered}
          watching={everyone}
        />
        <OverlayDriver />
      </Canvas>
      <Labels game={game} seat={seat} selection={selection} plan={plan} />
      <Tokens game={game} tokens={tokens} seat={seat} />
    </div>
  );
}
