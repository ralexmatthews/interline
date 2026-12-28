import { useRef, type ReactNode } from "react";
import type { Token } from "../app/tokens.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import { spotAt } from "../data/highwayMap.ts";
import { ownerOf, type GameState, type Night } from "../engine/index.ts";
import { playerColor } from "../ui/colors.ts";
import { listOf, money, nameOf, plural } from "../ui/describe.ts";
import { Shield } from "../ui/Shield.tsx";
import { busyParts } from "./Labels.tsx";
import { placeStacks, platesOver } from "./layout.ts";
import { useOverlay } from "./overlay.tsx";

/** Between a place and its buttons, in pixels. */
const GAP = 22;

type Item = {
  key: string;
  className?: string;
  press: () => void;
  face: ReactNode;
};

const priceOf = (game: GameState, nights: Night[]): string => {
  const { price } = nights[0]!;
  if (price === 0) return "free";
  const payees = nights.map(({ to }) =>
    to === null ? "the bank" : nameOf(game, to),
  );
  return `${money(price)} to ${listOf(payees, "or")}`;
};

function itemFor(token: Token, game: GameState): Item {
  const { act, addLeg, cutPlan, driveTo, toggleBuy, toggleSleep } =
    gameStore.getState();
  switch (token.kind) {
    case "start":
      return {
        key: "start",
        className: "go",
        press: () => act(token.action),
        face: <b>Start here</b>,
      };
    case "pickUp": {
      const { job, dots, action } = token;
      return {
        key: "pickUp",
        className: "go",
        press: () => act(action),
        face: (
          <>
            <b>Take the job</b>
            <small>
              {job.to}, {plural(dots, "dot")}, {money(job.pay)}
            </small>
          </>
        ),
      };
    }
    case "startRun":
      return {
        key: "startRun",
        className: "go",
        press: () => act(token.action),
        face: <b>Cannonball run to {token.to}</b>,
      };
    case "go": {
      const { highways, path, today, replaces } = token;
      const notes = [
        today < path.length ? `${today} of them today` : [],
        replaces ? "instead of your route" : [],
      ].flat();
      return {
        key: `go ${highways.join()} ${path.length}`,
        className: "go",
        press: () => driveTo(path),
        face: (
          <>
            {highways.map((id) => (
              <Shield key={id} highway={id} owner={ownerOf(game, id)} />
            ))}
            <b>Go {plural(path.length, "dot")}</b>
            {notes.length > 0 && <small>{notes.join(", ")}</small>}
          </>
        ),
      };
    }
    case "way": {
      const { highways, path } = token;
      return {
        key: `way ${highways.join()} ${path.length}`,
        press: () => addLeg(path),
        face: (
          <>
            {highways.map((id) => (
              <Shield key={id} highway={id} owner={ownerOf(game, id)} />
            ))}
            <span>Add {plural(path.length, "dot")}</span>
          </>
        ),
      };
    }
    case "sleep": {
      const { index, planned, nights } = token;
      return {
        key: "sleep",
        press: () => toggleSleep(index),
        face: (
          <>
            <b>{planned ? "Do not stop here" : "Sleep here"}</b>
            {!planned && <small>{priceOf(game, nights)}</small>}
          </>
        ),
      };
    }
    case "planBuy": {
      const { index, highway, price, planned } = token;
      return {
        key: `planBuy ${highway}`,
        className: "buy",
        press: () => toggleBuy(index, highway),
        face: (
          <>
            <b>{planned ? "Do not buy" : "Stop and buy"}</b>
            <Shield highway={highway} owner={null} />
            {!planned && <span>{money(price)}</span>}
          </>
        ),
      };
    }
    case "cut":
      return {
        key: "cut",
        press: () => cutPlan(token.index),
        face: <span>End the route here</span>,
      };
    case "buy": {
      const { highway, price, action, why } = token;
      return {
        key: `buy ${highway}`,
        className: why === null ? "buy" : "buy faded",
        press: () => act(action),
        face: (
          <>
            <b>Buy</b>
            <Shield highway={highway} owner={null} />
            <span>{money(price)}</span>
          </>
        ),
      };
    }
  }
}

/** Everything to press on the board, and money rising from it. */
export function Tokens(props: {
  game: GameState;
  tokens: Token[];
  seat: number;
}) {
  const { game, tokens, seat } = props;
  const going = useGame((s) => s.going);
  const floats = useGame((s) => s.floats);
  // A notice changes how much room there is.
  useGame((s) => s.notice);
  const layer = useRef<HTMLDivElement>(null);
  const sides = useRef(new Map<string, number>());
  const stacks = Map.groupBy(going ? [] : tokens, ({ at }) => at);

  useOverlay((toScreen, screen) => {
    const children = [...layer.current!.children] as HTMLElement[];
    const buttons = children.flatMap((el) => {
      const key = el.dataset.stack;
      if (key === undefined) return [];
      const { offsetWidth: width, offsetHeight: height } = el;
      return [{ el, key, at: toScreen(spotAt(key)), width, height }];
    });
    const placed = placeStacks(
      buttons,
      screen,
      [...platesOver(layer.current!), ...busyParts()],
      GAP,
      sides.current,
    );
    for (const { el, key } of buttons) {
      const { x, y } = placed.get(key)!;
      el.style.translate = `${x}px ${y}px`;
    }
    for (const el of children) {
      const float = floats.find(({ id }) => String(id) === el.dataset.float);
      if (!float) continue;
      const { x, y } = toScreen(float.at);
      el.style.translate = `${x}px ${y}px`;
    }
  });

  return (
    <div
      ref={layer}
      className="tokens"
      style={{ ["--mine" as string]: playerColor(game.players[seat]!.id) }}
    >
      {[...stacks].map(([at, group]) => (
        <div key={at} data-stack={at} className="stack">
          {group.map((token) => {
            const { key, className, press, face } = itemFor(token, game);
            return (
              <button
                key={key}
                className={`token ${className ?? ""}`}
                onClick={press}
              >
                {face}
              </button>
            );
          })}
        </div>
      ))}
      {floats.map(({ id, text, player }) => (
        <span
          key={id}
          data-float={id}
          className="float"
          style={{ ["--mine" as string]: playerColor(player) }}
        >
          <span>{text}</span>
        </span>
      ))}
    </div>
  );
}
