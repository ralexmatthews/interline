import type { RoomView } from "../src/net/protocol.ts";
import { redact } from "../src/net/redact.ts";
import { hasStandIn, hasTv, statusOf } from "./room.ts";
import type { RoomData } from "./roomTypes.ts";

export type Viewer =
  { kind: "host" } | { kind: "seat"; seat: number } | { kind: "view" };

export type Presence = {
  /** By seat. Bots are always there. */
  seats: boolean[];
  hostConnected: boolean;
};

/** What one device gets to know of a room. */
export function roomViewFor(
  room: RoomData,
  viewer: Viewer,
  { seats: connected, hostConnected }: Presence,
): RoomView {
  const { code, rev, seats, table, hostRejoinCode } = room;
  const status = statusOf(room);
  const playable = status === "incompatible" ? null : table;
  const seat = viewer.kind === "seat" ? viewer.seat : null;
  const standsIn = seats.map(
    (_, i) => playable !== null && hasStandIn(room, i),
  );
  return {
    code,
    rev,
    status,
    seats: seats.map(({ name, bot }, i) => ({
      name,
      kind: bot === null ? "human" : "bot",
      connected: connected[i]!,
      standIn: standsIn[i]!,
    })),
    // While a bot plays for them there is nothing for them to press either.
    game:
      playable &&
      redact(playable.game, seat !== null && standsIn[seat] ? null : seat),
    tv: hasTv(room),
    hostConnected,
    hostRejoinCode: viewer.kind === "view" ? null : hostRejoinCode,
    you:
      seat === null
        ? null
        : {
            seat,
            rejoinCode: seats[seat]!.rejoinCode!,
            plan: playable?.plans[seat] ?? [],
            auto: playable?.auto[seat] ?? false,
            going: playable?.game.current === seat && playable.going,
          },
  };
}
