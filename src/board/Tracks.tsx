import { useMemo } from "react";
import {
  BoxGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import type { Board, TrackId } from "../data/railMap.ts";
import type { GameState } from "../engine/index.ts";
import { ACCENT, PAPER, playerColor, POST, RAIL, TIES } from "../ui/colors.ts";
import { dotsOf, endsOf } from "./geometry.ts";
import { Many, type Copy } from "./Many.tsx";
import { Stroke } from "./shapes.tsx";
import { LAYER, PIECES, toWorld } from "./space.ts";

const BOX = new BoxGeometry(1, 1, 1);
const POST_SHAPE = new CylinderGeometry(0.2 * PIECES, 0.2 * PIECES, 0.08, 18);
const PAINT = new MeshStandardMaterial({ roughness: 0.85 });
/** For track nobody has built. */
const FAINT = new MeshStandardMaterial({
  roughness: 0.85,
  transparent: true,
  opacity: 0.6,
  depthWrite: false,
});
/** Bed and rails stop at the city's disc. */
const CITY_GAP = 0.45 * PIECES;

const BARE = {
  every: 0.42,
  size: [0.1 * PIECES, 0.05, 0.38 * PIECES],
  height: 0.045,
} as const;
const BUILT = {
  every: 0.3 * PIECES,
  size: [0.11 * PIECES, 0.05, 0.6 * PIECES],
  height: 0.1,
} as const;
const BED = 0.86 * PIECES;
const RAILS = { apart: 0.19 * PIECES, width: 0.055 * PIECES };

function layTracks(
  board: Board,
  owners: GameState["owners"],
  open: ReadonlySet<TrackId>,
) {
  const faint: Copy[] = [];
  const flat: Copy[] = [];
  const raised: Copy[] = [];
  const posts: Copy[] = [];
  const faintPosts: Copy[] = [];
  for (const track of board.tracks.values()) {
    const [from, to] = endsOf(board, track);
    const a = new Vector3(...toWorld(from));
    const b = new Vector3(...toWorld(to));
    const reach = a.distanceTo(b) - CITY_GAP * 2;
    const middle = a.clone().lerp(b, 0.5);
    const turn = new Quaternion().setFromEuler(
      new Euler(0, -Math.atan2(b.z - a.z, b.x - a.x), 0),
    );
    const piece = (
      at: [number, number, number],
      size: readonly [number, number, number],
      color: string,
    ): Copy => ({
      matrix: new Matrix4().compose(
        new Vector3(...at).applyQuaternion(turn).add(middle),
        turn,
        new Vector3(...size),
      ),
      color,
    });
    const owner = owners[track.id] ?? null;
    const { every, size, height } = owner === null ? BARE : BUILT;
    const isOpen = open.has(track.id);
    const bare = isOpen ? TIES.open : TIES.bare;
    const ties = Math.floor(reach / every);
    for (let i = 0; i < ties; i++) {
      const along = (i + 0.5 - ties / 2) * every;
      const color = owner === null ? bare : TIES.built;
      const list = owner !== null ? raised : isOpen ? flat : faint;
      list.push(piece([along, height, 0], size, color));
    }
    if (owner !== null) {
      raised.push(
        piece([0, 0.04, 0], [reach, 0.07, BED], playerColor(owner)),
        piece([0, 0.16, -RAILS.apart], [reach, 0.07, RAILS.width], RAIL),
        piece([0, 0.16, RAILS.apart], [reach, 0.07, RAILS.width], RAIL),
      );
    }
    for (const dot of dotsOf(board, track))
      (owner === null && !isOpen ? faintPosts : posts).push({
        matrix: new Matrix4().setPosition(
          ...toWorld(dot, owner === null ? 0.06 : 0.2),
        ),
        color: owner === null ? (isOpen ? bare : POST) : PAPER,
      });
  }
  return { faint, flat, raised, posts, faintPosts };
}

export function Tracks(props: {
  board: Board;
  game: GameState;
  /** Starter tracks that can be placed now. */
  open: ReadonlySet<TrackId>;
  selected: TrackId | null;
}) {
  const { board, game, open, selected } = props;
  // Every action makes a new `owners`, but few change it.
  const owners = JSON.stringify(game.owners);
  const { faint, flat, raised, posts, faintPosts } = useMemo(
    () => layTracks(board, JSON.parse(owners), open),
    [board, owners, open],
  );
  const chosen = selected === null ? null : board.tracks.get(selected)!;
  return (
    <>
      {chosen && (
        <Stroke
          from={endsOf(board, chosen)[0]}
          to={endsOf(board, chosen)[1]}
          width={13 * PIECES}
          color={ACCENT}
          height={LAYER.highlight}
        />
      )}
      <Many geometry={BOX} material={FAINT} copies={faint} />
      <Many geometry={POST_SHAPE} material={FAINT} copies={faintPosts} />
      <Many geometry={BOX} material={PAINT} copies={flat} />
      <Many geometry={BOX} material={PAINT} copies={raised} castShadow />
      <Many geometry={POST_SHAPE} material={PAINT} copies={posts} />
    </>
  );
}
