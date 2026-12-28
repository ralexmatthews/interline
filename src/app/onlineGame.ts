import { createStore, type StoreApi } from "zustand/vanilla";
import { checkAction } from "../engine/index.ts";
import type { OwnSeat, RoomView, SeatMsg } from "../net/protocol.ts";
import {
  cutAfter,
  stepsToday,
  withBuy,
  withLeg,
  withoutLastLeg,
  withSleep,
  type Plan,
} from "./plan.ts";
import type { LogEntry } from "./save.ts";
import { NOTHING_OPEN, NOTHING_SHOWN, shownAfter, type Play } from "./shown.ts";
import { isBotTurn } from "./table.ts";

/** After this long without an answer, people get their buttons back. */
export const ANSWER_MS = 3_000;

type RouteEdit = Omit<Extract<SeatMsg, { t: "route" }>, "t" | "id">;

/** The game of an online room, as this device sees it. */
export type OnlineGame = {
  store: StoreApi<Play>;
  /** What the server says the room is like now. `log` is the whole log on a
   * welcome, and otherwise what is new. */
  receive: (room: RoomView, log: LogEntry[], welcome: boolean) => void;
  /** The server did what was sent. */
  accepted: (id: string) => void;
  /** It did not, for this reason. */
  refused: (id: string, message: string) => void;
  notify: (message: string) => void;
  /** For another room, or none. */
  reset: () => void;
};

const EMPTY = {
  game: null,
  seat: null,
  plans: [],
  auto: [],
  going: false,
  log: [],
  ...NOTHING_SHOWN,
  notice: null,
} satisfies Partial<Play>;

/**
 * The server has the game. This keeps what the server last said, and sends what
 * the person does. Routes change on the screen at once, before the server has
 * answered.
 *
 * Messages go one at a time and in order. One that was on its way when the
 * connection was lost is sent again with the same id, which the server counts
 * once.
 */
export function createOnlineGame(options: {
  /** False while not connected. */
  send: (msg: SeatMsg) => boolean;
  newId: () => string;
  leave: () => void;
}): OnlineGame {
  /** The first is on its way if `sent`. */
  let outbox: SeatMsg[] = [];
  let sent = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** As the server last said. */
  let own: OwnSeat | null = null;

  const store = createStore<Play>((set, get) => {
    const post = (msg: SeatMsg): void => {
      const last = outbox.at(-1);
      const waiting = !(sent && outbox.length === 1);
      if (msg.t === "route" && last?.t === "route" && waiting)
        outbox[outbox.length - 1] = { ...last, ...msg };
      else outbox.push(msg);
      if (!sent) transmit();
    };
    const postRoute = (edit: RouteEdit): void =>
      post({ t: "route", id: options.newId(), ...edit });

    /** Changes this person's route, on their turn. */
    const change = (edit: (plan: Plan) => Plan): void => {
      const { game, plans } = get();
      if (!game || game.phase.kind !== "turn" || isBotTurn(game)) return;
      const steps = edit(plans[game.current]!);
      const from = game.players[game.current]!.at!;
      set({
        plans: plans.with(game.current, steps),
        selection: null,
        going: false,
        notice: null,
      });
      postRoute({ plan: { from, steps }, going: false });
    };

    return {
      ...EMPTY,
      saveFailed: false,

      leave: options.leave,
      act: (action) => {
        const { game, going } = get();
        if (!game || isBotTurn(game)) return false;
        if (outbox.some(({ t }) => t === "action")) return false;
        const error = checkAction(game, action);
        set({ notice: error?.message ?? null, going: false });
        if (going) postRoute({ going: false });
        if (error) return false;
        post({ t: "action", id: options.newId(), action });
        return true;
      },
      select: (selection) => {
        const { going } = get();
        set({ selection, going: false, notice: null });
        if (going) postRoute({ going: false });
      },
      openSheet: (sheet) => set({ sheet }),
      nextNews: () => set({ news: get().news.slice(1) }),

      setPlanning: (planning) =>
        set({ ...NOTHING_OPEN, planning, notice: null }),
      driveTo: (path) => {
        change(() => withLeg([], path));
        get().startGo();
      },
      addLeg: (path) => change((plan) => withLeg(plan, path)),
      undoLeg: () => change(withoutLastLeg),
      clearPlan: () => change(() => []),
      cutPlan: (index) => change((plan) => cutAfter(plan, index)),
      toggleSleep: (index) => change((plan) => withSleep(plan, index)),
      toggleBuy: (index, highway) =>
        change((plan) => withBuy(plan, index, highway)),

      setAuto: (seat, on) => {
        if (seat !== get().seat) return;
        set({ auto: get().auto.with(seat, on) });
        postRoute({ auto: on });
      },
      startGo: () => {
        const { game, going, plans } = get();
        if (!game || going || isBotTurn(game)) return;
        if (stepsToday(game, plans[game.current]!) === 0) return;
        set({ going: true, ...NOTHING_OPEN, notice: null });
        postRoute({ going: true });
      },
      skipBots: null,
    };
  });

  /** Shows this seat's route as the server has it, unless a change to it is
   * still on its way there. */
  const showOwn = (): void => {
    const { game } = store.getState();
    if (!game || outbox.length > 0) return;
    const { players } = game;
    store.setState({
      plans: players.map((_, i) => (i === own?.seat ? own.plan : [])),
      auto: players.map((_, i) => i === own?.seat && own.auto),
      going: own?.going ?? false,
    });
  };

  const empty = (): void => {
    clearTimeout(timer);
    outbox = [];
    sent = false;
  };
  const giveUp = (notice: string): void => {
    empty();
    showOwn();
    store.setState({ notice });
  };

  /** Sends the first message, or sends it again. */
  const transmit = (): void => {
    clearTimeout(timer);
    const [first] = outbox;
    sent = first !== undefined && options.send(first);
    if (sent)
      timer = setTimeout(
        () => giveUp("The server did not answer. Try that again."),
        ANSWER_MS,
      );
  };

  return {
    store,
    receive: (room, news, welcome) => {
      const before = store.getState();
      const { game } = room;
      own = room.you;
      const seat = own?.seat ?? null;
      if (!game) {
        empty();
        store.setState({ ...EMPTY, seat });
        return;
      }
      const lastId = before.log.at(-1)?.id ?? -1;
      const fresh = news.filter(({ id }) => id > lastId);
      const first = {
        ...NOTHING_SHOWN,
        sheet: game.phase.kind === "gameOver" ? ("score" as const) : null,
      };
      store.setState({
        game,
        seat,
        log: welcome ? news : [...before.log, ...fresh],
        ...(!before.game
          ? first
          : game !== before.game && {
              notice: null,
              ...shownAfter(
                before,
                { game: before.game, going: before.going, seat },
                game,
                fresh.map(({ event }) => event),
              ),
            }),
      });
      if (welcome) transmit();
      showOwn();
    },
    accepted: (id) => {
      if (outbox[0]?.id !== id) return;
      outbox.shift();
      transmit();
      showOwn();
    },
    refused: (id, message) => {
      if (outbox[0]?.id === id) giveUp(message);
    },
    notify: (notice) => store.setState({ notice }),
    reset: () => {
      empty();
      own = null;
      store.setState(EMPTY);
    },
  };
}
