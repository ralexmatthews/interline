import { isBotTurn } from "../app/store.ts";
import { useGame } from "../app/useGame.ts";
import type { TrackId } from "../data/railMap.ts";
import {
  allSettled,
  boardOf,
  grantFor,
  ownerOf,
  trackCost,
  type GameState,
} from "../engine/index.ts";
import { ActionButton } from "./ActionButton.tsx";
import { money, nameOf, plural, trackName } from "./describe.ts";

export function BuildButton({
  game,
  track,
}: {
  game: GameState;
  track: TrackId;
}) {
  const cost = trackCost(game.rules, boardOf(game).tracks.get(track)!);
  const grant = grantFor(game, track);
  const player = game.players[game.current]!.id;
  return (
    <>
      <ActionButton game={game} action={{ type: "build", player, track }}>
        Build {trackName(game, track)} · {money(cost)}
      </ActionButton>
      {grant > 0 && <p className="quiet">Then a {money(grant)} land grant.</p>}
      {game.spikeBy === null && allSettled(game, track) && (
        <p className="warning">Building this drives the Golden Spike.</p>
      )}
    </>
  );
}

export function TrackPanel({
  game,
  track,
}: {
  game: GameState;
  track: TrackId;
}) {
  const train = useGame((s) => s.train);
  const info = boardOf(game).tracks.get(track)!;
  const owner = ownerOf(game, track);
  const player = game.players[game.current]!;
  const acting = !isBotTurn(game);
  const riding = player.trains[train]?.position.at === "track";
  const toll =
    owner !== null && owner !== player.id && !riding
      ? ` · ${money(game.rules.toll)} toll`
      : "";
  return (
    <section>
      <h3>{trackName(game, track)}</h3>
      <p className="quiet">
        {plural(info.spaces, "space")},{" "}
        {owner === null ? "not built" : `owned by ${nameOf(game, owner)}`}
      </p>
      {acting && game.phase.kind === "starterTrack" && (
        <ActionButton
          game={game}
          action={{ type: "placeStarter", player: player.id, track }}
        >
          Place it · {money(trackCost(game.rules, info))}
        </ActionButton>
      )}
      {acting && game.phase.kind === "turn" && owner === null && (
        <BuildButton game={game} track={track} />
      )}
      {acting && game.phase.kind === "turn" && owner !== null && (
        <ActionButton
          game={game}
          action={{ type: "move", player: player.id, train, track }}
        >
          Move{player.trains.length > 1 && ` train ${train + 1}`} here{toll}
        </ActionButton>
      )}
    </section>
  );
}
