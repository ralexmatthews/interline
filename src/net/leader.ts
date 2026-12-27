import type { SeatView } from "./protocol.ts";

/** Whose seat runs the lobby of a room without a big screen: the first person
 * who is here. So nobody is stuck if that phone is gone for a while. -1 before
 * anyone has joined. */
export function leaderOf(
  seats: readonly Pick<SeatView, "kind" | "connected">[],
): number {
  const here = seats.findIndex(
    ({ kind, connected }) => kind === "human" && connected,
  );
  return here < 0 ? seats.findIndex(({ kind }) => kind === "human") : here;
}
