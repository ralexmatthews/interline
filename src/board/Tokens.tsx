import { invalidate, useFrame } from "@react-three/fiber";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Vector3 } from "three";
import type { Token } from "../app/tokens.ts";
import type { Goal } from "../app/view.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import type { Board, Cargo, CityId } from "../data/railMap.ts";
import type { GameState, Ticket, TripRoute } from "../engine/index.ts";
import { CargoIcon } from "../ui/cargo.tsx";
import { playerColor } from "../ui/colors.ts";
import { money, plural, trackName } from "../ui/describe.ts";
import { Icon } from "../ui/Icon.tsx";
import { endsOf, trainSpots, type Point, type Rect } from "./geometry.ts";
import { layoutPins, type Pin, type Screen } from "./layout.ts";
import { lookAt } from "./look.ts";
import { toWorld } from "./space.ts";

type ToScreen = (point: Point) => Point;
/** Set by the tokens, called by the board after the camera moves. */
export type Draw = RefObject<
  ((toScreen: ToScreen, screen: Screen) => void) | null
>;

const HEIGHT = 0.3;

/** Goes inside the canvas, and keeps the tokens on their places. */
export function TokenDriver({ drawRef }: { drawRef: Draw }) {
  const flat = useRef(new Vector3());
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    drawRef.current?.((point) => {
      const { x, y } = flat.current
        .set(...toWorld(point, HEIGHT))
        .project(camera);
      return {
        x: ((x + 1) / 2) * size.width,
        y: ((1 - y) / 2) * size.height,
      };
    }, size);
  });
  return null;
}

type Item = {
  pin: Pin;
  className: string;
  label: string;
  press: () => void;
  face: ReactNode;
};

const Disc = (props: {
  icon: Parameters<typeof Icon>[0]["name"];
  tag?: string;
}) => (
  <>
    <Icon name={props.icon} />
    {props.tag && <small>{props.tag}</small>}
  </>
);

function rideTag(route: TripRoute): string {
  const tolls = Object.values(route.tolls).reduce((sum, t) => sum + t, 0);
  const cost = tolls + route.trackCost;
  const time =
    route.turns > 1
      ? plural(route.turns, "turn")
      : plural(route.spaces, "move");
  return cost > 0 ? `${time} · ${money(cost)}` : time;
}

const Loads = ({ cargo, count }: { cargo: Cargo; count: number }) =>
  Array.from({ length: count }, (_, i) => <CargoIcon key={i} cargo={cargo} />);

/** The token that was tapped once and needs a second tap. */
type Armed = { key: string | null; arm: (key: string | null) => void };

/** Any click that is not on the armed token calls it off. */
function useArmed(): Armed {
  const [key, arm] = useState<string | null>(null);
  useEffect(() => {
    if (key === null) return;
    const callOff = ({ target }: MouseEvent) => {
      const token = (target as Element).closest<HTMLElement>("[data-pin]");
      if (token?.dataset.pin !== key) arm(null);
    };
    document.addEventListener("click", callOff, true);
    return () => document.removeEventListener("click", callOff, true);
  }, [key]);
  return { key, arm };
}

function itemFor(
  token: Token,
  board: Board,
  game: GameState,
  selected: number,
  armed: Armed,
): Item {
  const cityAt = (id: CityId): Point => board.cities.get(id)!;
  const { act, openSheet, selectTrain, chooseRoute, startGo } =
    gameStore.getState();
  const player = game.players[game.current]!;
  const faded = (why: string | null) => (why === null ? "" : " faded");
  const train = player.trains[selected];
  const position = train?.position;
  const aboard = train?.cargo ?? [];
  // The cards slide over when the load changes, so they come back as new ones.
  const card = (name: string): Pin => {
    const place = position?.at === "city" ? position.city : "";
    const key = `${name} ${selected} ${aboard.length} ${place}`;
    return { key, kind: "cargo" };
  };
  switch (token.kind) {
    case "arrow": {
      const { to, toll, action, why, track } = token;
      return {
        pin: { key: `arrow ${track} ${to}`, kind: "arrow", to: cityAt(to) },
        className: `disc turning${faded(why)}`,
        label: `Move to ${to}${toll > 0 ? `, ${money(toll)} toll` : ""}`,
        press: () => act(action),
        face: <Disc icon="arrow" tag={toll > 0 ? money(toll) : undefined} />,
      };
    }
    case "load": {
      const { cargo, left, action, why } = token;
      return {
        pin: card("load"),
        className: `card${faded(why)}`,
        label: `Load ${cargo}, ${left} left`,
        press: () => act(action),
        face: (
          <>
            <b>Load {cargo}</b>
            <span>
              <CargoIcon cargo={cargo} />
              {left > 0 ? `${left} left` : "None left"}
            </span>
          </>
        ),
      };
    }
    case "deliver": {
      const { order, pay, action, why } = token;
      const { cargo, loads } = order;
      return {
        pin: card("deliver"),
        className: `card ${why === null ? "mine" : "faded"}`,
        label: `Deliver ${plural(loads, "load")} of ${cargo} for ${money(pay)}`,
        press: () => act(action),
        face: (
          <>
            <b>
              {why === null ? "Deliver" : "Wants"} {money(pay)}
            </b>
            <span>
              <Loads cargo={cargo} count={loads} />
            </span>
          </>
        ),
      };
    }
    case "dump": {
      const { cargo, action } = token;
      const pin = card(`dump ${cargo}`);
      const sure = armed.key === pin.key;
      const held = aboard.filter((c) => c === cargo).length;
      return {
        pin,
        className: `card${sure ? " sure" : ""}`,
        label: sure
          ? `Throw away? Press again to lose 1 load of ${cargo}`
          : `Throw away 1 load of ${cargo}`,
        press: () => {
          armed.arm(sure ? null : pin.key);
          if (sure) act(action);
        },
        face: (
          <>
            <b>{sure ? "Throw away?" : "On board"}</b>
            <span>
              <Loads cargo={cargo} count={sure ? 1 : held} />
            </span>
          </>
        ),
      };
    }
    case "workshop":
      return {
        pin: { key: `workshop ${token.train}`, kind: "workshop" },
        className: "disc",
        label: "Upgrades",
        press: () => openSheet("workshop"),
        face: <Disc icon="wrench" />,
      };
    case "train": {
      const other = token.train;
      const at = trainSpots(board, game.players)[game.current]![other]!;
      return {
        pin: { key: `train ${other}`, kind: "train", at },
        className: "disc mine",
        label: `Play train ${other + 1}`,
        press: () => {
          selectTrain(other);
          lookAt([at]);
        },
        face: <Disc icon="train" tag={`Train ${other + 1}`} />,
      };
    }
    case "home":
      return {
        pin: {
          key: `home ${token.city}`,
          kind: "home",
          at: cityAt(token.city),
        },
        className: `disc mine${faded(token.why)}`,
        label: `Make ${token.city} your home`,
        press: () => act(token.action),
        face: <Disc icon="home" tag="Home" />,
      };
    case "build": {
      const { track, cost, action, why, spike } = token;
      const [a, b] = endsOf(board, board.tracks.get(track)!);
      const at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const price = cost > 0 ? money(cost) : "Free";
      return {
        pin: { key: `build ${track}`, kind: "build", at },
        className: `disc build${faded(why)}`,
        label: `Build ${trackName(game, track)}, ${price}${spike ? ". Drives the Golden Spike" : ""}`,
        press: () => act(action),
        face: <Disc icon="hammer" tag={spike ? `${price} · spike` : price} />,
      };
    }
    case "ride": {
      const { at, choice, shown, stop, route } = token;
      const way = shown ? "Ride" : `Show the ${choice} way`;
      return {
        pin: {
          key: `ride ${choice} ${shown} ${at}`,
          kind: "ride",
          at: cityAt(at),
        },
        className: `disc ${shown ? "mine" : ""}${faded(stop)}`,
        label: `${way} to ${at}, ${plural(route.turns, "turn")}`,
        press: () => (shown ? startGo() : chooseRoute(choice)),
        face: <Disc icon="flag" tag={rideTag(route)} />,
      };
    }
  }
}

function pointersTo(goals: Goal[], flagged: Ticket | null, board: Board) {
  const wanted = goals.filter((g) => g.mine).map((g) => g.city);
  if (flagged) wanted.push(flagged.from, flagged.to);
  return [...new Set(wanted)].map((city): Item => {
    const at = board.cities.get(city)!;
    return {
      pin: { key: `pointer ${city}`, kind: "pointer", at },
      className: "pointer turning",
      label: `Show ${city}`,
      press: () => lookAt([at]),
      face: (
        <>
          <Icon name="arrow" />
          <span>{city}</span>
        </>
      ),
    };
  });
}

/** The parts of the board under a plate or message. */
function platesOver(layer: HTMLElement): Rect[] {
  const { left, top } = layer.getBoundingClientRect();
  const plates = layer.closest(".game")!.querySelectorAll(".plate:not(.sheet)");
  return [...plates].map((plate) => {
    const box = plate.getBoundingClientRect();
    return {
      x0: box.left - left,
      x1: box.right - left,
      y0: box.top - top,
      y1: box.bottom - top,
    };
  });
}

/** Everything to press on the board, and money rising from it. */
export function Tokens(props: {
  board: Board;
  game: GameState;
  tokens: Token[];
  goals: Goal[];
  flagged: Ticket | null;
  viewer: number;
  drawRef: Draw;
}) {
  const { board, game, tokens, goals, flagged, viewer, drawRef } = props;
  const train = useGame((s) => s.train);
  const going = useGame((s) => s.going);
  const floats = useGame((s) => s.floats);
  // A notice changes how much room there is.
  useGame((s) => s.notice);
  const layer = useRef<HTMLDivElement>(null);
  const armed = useArmed();
  const items = [
    ...(going
      ? []
      : tokens.map((token) => itemFor(token, board, game, train, armed))),
    ...pointersTo(goals, flagged, board),
  ];

  useLayoutEffect(() => {
    const playing = game.phase.kind === "turn" && tokens.length > 0;
    const spot = playing
      ? trainSpots(board, game.players)[game.current]![train]!
      : null;
    drawRef.current = (toScreen, screen) => {
      const placed = layoutPins(
        items.map((item) => item.pin),
        spot,
        toScreen,
        screen,
        platesOver(layer.current!),
      );
      for (const el of layer.current!.children as Iterable<HTMLElement>) {
        const { pin, float } = el.dataset;
        if (pin !== undefined) {
          const { x, y, turn, shown } = placed.get(pin)!;
          el.style.translate = `${x}px ${y}px`;
          el.style.setProperty("--turn", `${turn}rad`);
          el.hidden = !shown;
        } else {
          const found = floats.find(({ id }) => String(id) === float);
          if (!found) continue;
          const { x, y } = toScreen(found.at);
          el.style.translate = `${x}px ${y}px`;
        }
      }
    };
    invalidate();
    return () => {
      drawRef.current = null;
    };
  });

  return (
    <div
      ref={layer}
      className="tokens"
      style={{
        ["--mine" as string]: playerColor(game.players[viewer]!.id),
      }}
    >
      {items.map(({ pin, className, label, press, face }) => (
        <button
          key={pin.key}
          data-pin={pin.key}
          className={`token ${className}`}
          aria-label={label}
          onClick={press}
        >
          {face}
        </button>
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
