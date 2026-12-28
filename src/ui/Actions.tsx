import { useState, type ReactNode } from "react";
import { stepsToday, type Plan } from "../app/plan.ts";
import type { Sheet } from "../app/shown.ts";
import { isBotTurn } from "../app/table.ts";
import { buysHere, jobHere } from "../app/tokens.ts";
import {
  gameStore,
  lookOver,
  useGame,
  usePlan,
  useViewer,
} from "../app/useGame.ts";
import { lookBack } from "../board/look.ts";
import {
  nightsAt,
  type Action,
  type GameState,
  type Night,
} from "../engine/index.ts";
import { ownerColor, playerColor } from "./colors.ts";
import { money, nameOf, plural } from "./describe.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { usePause } from "./usePause.ts";

const toggle = (sheet: Sheet) => {
  const store = gameStore.getState();
  store.openSheet(store.sheet === sheet ? null : sheet);
};

/** One round thing to do, with a symbol and a word. */
function Do(props: {
  icon: IconName;
  children: string;
  press: () => void;
  /** "main" is the likely next step, "offer" something to buy, and "end" what
   * ends the day. */
  look?: "main" | "offer" | "end";
  /** A few letters on its edge. */
  badge?: string | number | null;
  disabled?: boolean;
  /** For a switch: whether it is on. */
  on?: boolean;
}) {
  const { icon, children, press, look, badge = null, disabled, on } = props;
  return (
    <button
      className={`do ${look ?? ""}`}
      disabled={disabled}
      aria-pressed={on}
      onClick={press}
    >
      <Icon name={icon} />
      {children}
      {badge !== null && <small>{badge}</small>}
    </button>
  );
}

/** A choice in words, next to the way back. */
function Choice(props: { back: () => void; children: ReactNode }) {
  return (
    <div className="actions">
      <Do icon="back" press={props.back}>
        Back
      </Do>
      <div className="choices">{props.children}</div>
    </div>
  );
}

const priceOf = (game: GameState, { to, price }: Night): string =>
  price === 0
    ? "Free"
    : `${money(price)} to ${to === null ? "the bank" : nameOf(game, to)}`;

function AutoDrive({ seat }: { seat: number }) {
  const on = useGame((s) => s.auto[seat]!);
  return (
    <Do
      icon="auto"
      on={on}
      press={() => gameStore.getState().setAuto(seat, !on)}
    >
      Auto
    </Do>
  );
}

function Lists({ game, ready }: { game: GameState; ready: boolean }) {
  const offers = !isBotTurn(game) && buysHere(game).length > 0;
  return (
    <>
      <Do icon="jobs" press={() => toggle("jobs")}>
        Jobs
      </Do>
      <Do
        icon="buy"
        look={offers ? "offer" : undefined}
        disabled={!ready}
        press={() => toggle("shop")}
      >
        Buy
      </Do>
    </>
  );
}

/** What a person can do on their turn. Give it a new `key` each turn. */
function Turn({ game, plan }: { game: GameState; plan: Plan }) {
  const ready = usePause();
  const going = useGame((s) => s.going);
  const planning = useGame((s) => s.planning);
  const looking = useGame((s) => s.selection?.kind === "trip");
  const auto = useGame((s) => s.auto[game.current]!);
  /** The game in which they pressed Sleep, which is over once it changes. */
  const [asked, setAsked] = useState<GameState | null>(null);
  const { phase } = game;
  if (phase.kind !== "turn") return null;
  const { id, at } = game.players[game.current]!;
  const { act, clearPlan, select, setPlanning, startGo, undoLeg } =
    gameStore.getState();

  if (planning) {
    const none = plan.length === 0;
    return (
      <div className="actions">
        <Do icon="undo" disabled={none} press={undoLeg}>
          Undo
        </Do>
        <Do icon="clear" disabled={none} press={clearPlan}>
          Clear
        </Do>
        <AutoDrive seat={game.current} />
        <Do icon="done" look="main" press={() => setPlanning(false)}>
          Done
        </Do>
      </div>
    );
  }
  if (going)
    return (
      <div className="actions">
        <Do
          icon="stop"
          look="main"
          disabled={!ready}
          press={() => select(null)}
        >
          Stop
        </Do>
      </div>
    );

  const offer = jobHere(game);
  if (looking && offer) {
    const { job, dots, action } = offer;
    const back = () => {
      select(null);
      lookBack();
    };
    return (
      <Choice back={back}>
        <button className="do wide mine" onClick={() => act(action)}>
          Take this job
          <span>
            {plural(dots, "dot")}, {money(job.pay)}
          </span>
        </button>
      </Choice>
    );
  }

  const nights = nightsAt(game, id, at!);
  const sleep = ({ highway }: Night) => {
    const action: Action = { type: "endDay", player: id, highway };
    act(action);
  };
  if (asked === game)
    return (
      <Choice back={() => setAsked(null)}>
        {nights.map((night) => (
          <button
            key={night.highway}
            className="do wide end"
            onClick={() => sleep(night)}
          >
            Sleep here
            <span>
              <i
                className="chip"
                style={{ background: ownerColor(night.to) }}
              />
              {priceOf(game, night)}
            </span>
          </button>
        ))}
      </Choice>
    );

  const steps = stepsToday(game, plan);
  const { price } = nights[0]!;
  // There is nothing to think over once the driving is done.
  const sure = nights.length === 1 && phase.left === 0;
  return (
    <>
      {offer && (
        <button
          className="do wide mine"
          disabled={!ready}
          onClick={() => lookOver(offer.job)}
        >
          → {offer.job.to} {money(offer.job.pay)}
        </button>
      )}
      <div className="actions">
        <Do
          icon="drive"
          look={steps > 0 ? "main" : undefined}
          badge={steps > 0 ? steps : null}
          disabled={!ready || steps === 0}
          press={startGo}
        >
          {auto && steps > 0 ? "Auto" : "Drive"}
        </Do>
        <Do icon="route" disabled={!ready} press={() => setPlanning(true)}>
          Route
        </Do>
        <Lists game={game} ready={ready} />
        <Do
          icon="sleep"
          look="end"
          badge={price === 0 ? "Free" : money(price)}
          disabled={!ready}
          press={() => (sure ? sleep(nights[0]!) : setAsked(game))}
        >
          Sleep
        </Do>
      </div>
    </>
  );
}

/** While someone else plays. */
function Waiting({ game, plan }: { game: GameState; plan: Plan }) {
  const ready = usePause();
  const viewer = useViewer();
  const { skipBots } = gameStore.getState();
  return (
    <div className="actions">
      {game.phase.kind === "turn" && <Lists game={game} ready={ready} />}
      {plan.length > 0 && <AutoDrive seat={viewer} />}
      {/* Online there is no skipping, as everyone watches the same game. */}
      {skipBots && (
        <Do icon="skip" look="main" disabled={!ready} press={skipBots}>
          Skip
        </Do>
      )}
    </div>
  );
}

export function ShowScore() {
  const ready = usePause();
  return (
    <button
      className="do wide"
      disabled={!ready}
      onClick={() => toggle("score")}
    >
      Final score
    </button>
  );
}

/** Along the bottom: everything to do that is not on the map. */
export function Actions({ game }: { game: GameState }) {
  const plan = usePlan();
  const { id } = game.players[game.current]!;
  if (game.phase.kind === "gameOver") return <ShowScore />;
  return (
    <div className="deck" style={{ ["--mine" as string]: playerColor(id) }}>
      {isBotTurn(game) ? (
        <Waiting game={game} plan={plan} />
      ) : (
        <Turn key={`${game.day} ${game.current}`} game={game} plan={plan} />
      )}
    </div>
  );
}
