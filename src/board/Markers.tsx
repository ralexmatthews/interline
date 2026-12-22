import { useMemo } from "react";
import type { Goal } from "../app/view.ts";
import type { Board, CityId } from "../data/railMap.ts";
import type { PlayerId, Ticket } from "../engine/index.ts";
import { playerColor } from "../ui/colors.ts";
import { money } from "../ui/describe.ts";
import { Clock } from "./pieces/Clock.tsx";
import { Flag } from "./pieces/Flag.tsx";
import { toWorld } from "./space.ts";

/** Markers stand in a row behind their city, in map units. */
const BEHIND = 11;
const WIDE = { big: 17, small: 10 };

/** Clocks where tickets are going, and the viewer's flagged pickup. */
export function Markers(props: {
  board: Board;
  goals: Goal[];
  flagged: Ticket | null;
  viewer: PlayerId;
}) {
  const { board, goals, flagged, viewer } = props;
  const rows = useMemo(() => {
    const byCity = new Map<CityId, (Goal & { planned?: boolean })[]>();
    const add = (goal: Goal & { planned?: boolean }) =>
      byCity.set(goal.city, [...(byCity.get(goal.city) ?? []), goal]);
    for (const goal of goals.toSorted((a, b) => +b.mine - +a.mine)) add(goal);
    if (flagged)
      add({
        city: flagged.to,
        player: viewer,
        payout: flagged.payout,
        ticket: flagged.id,
        mine: true,
        planned: true,
      });
    return [...byCity];
  }, [goals, flagged, viewer]);

  return (
    <>
      {rows.flatMap(([id, row]) => {
        const city = board.cities.get(id)!;
        const widths = row.map(({ mine, planned }) =>
          mine && !planned ? WIDE.big : WIDE.small,
        );
        let x = city.x - widths.reduce((sum, w) => sum + w, 0) / 2;
        return row.map((goal, i) => {
          const at = { x: x + widths[i]! / 2, y: city.y - BEHIND };
          x += widths[i]!;
          return (
            <group key={goal.ticket} position={toWorld(at)}>
              <Clock
                color={playerColor(goal.player)}
                small={!goal.mine || goal.planned}
                payout={goal.mine ? money(goal.payout) : undefined}
              />
            </group>
          );
        });
      })}
      {flagged && (
        <group
          position={toWorld({
            x: board.cities.get(flagged.from)!.x + 7,
            y: board.cities.get(flagged.from)!.y - 7,
          })}
        >
          <Flag color={playerColor(viewer)} />
        </group>
      )}
    </>
  );
}
