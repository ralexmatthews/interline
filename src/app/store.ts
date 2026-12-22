import { createStore } from "zustand/vanilla";
import { decide, newMemories, type BotMemory } from "../bots/decide.ts";
import {
  applyAction,
  changesBetween,
  createGame,
  findOffer,
  ownerOf,
  type Action,
  type GameState,
  type PlayerSetup,
  type RouteChoices,
  type TicketId,
} from "../engine/index.ts";
import { loadGame, writeGame, type LogEntry } from "./save.ts";
import {
  farEnd,
  findTicket,
  nextMove,
  tripFor,
  type Selection,
} from "./trip.ts";
import { floatsBetween, viewerOf, type Float } from "./view.ts";

/** Older entries are dropped, so saves stay small. */
const LOG_LIMIT = 500;
const FLOAT_LIMIT = 6;

/** Opens over the board. */
export type Sheet = "tickets" | "info" | "workshop" | "score";

export type GameStore = {
  screen: "menu" | "game";
  game: GameState | null;
  bots: BotMemory[];
  log: LogEntry[];
  /** The ticket each seat has marked on the board. */
  flags: (TicketId | null)[];
  /** The latest money to show rising from the board. */
  floats: (Float & { id: number })[];
  selection: Selection | null;
  /** The current player's selected train. */
  train: number;
  routeChoice: keyof RouteChoices;
  /** The train is following its route. */
  going: boolean;
  sheet: Sheet | null;
  /** Why the last tap did nothing. */
  notice: string | null;
  saveFailed: boolean;
  /** Why the saved game was not loaded. */
  refused: string | null;

  newGame: (players: PlayerSetup[]) => void;
  leave: () => void;
  resume: () => void;
  /** For people. False when refused. */
  act: (action: Action) => boolean;
  select: (selection: Selection | null) => void;
  openSheet: (sheet: Sheet | null) => void;
  selectTrain: (train: number) => void;
  /** Marks a ticket on offer for the person looking. */
  flag: (ticket: TicketId | null) => void;
  chooseRoute: (choice: keyof RouteChoices) => void;
  startGo: () => void;
  goStep: () => void;
  botStep: () => void;
  skipBots: () => void;
};

export function isBotTurn(game: GameState): boolean {
  return (
    game.phase.kind !== "gameOver" && game.players[game.current]!.bot !== null
  );
}

const NOTHING_SELECTED = {
  selection: null,
  train: 0,
  routeChoice: "fastest",
  going: false,
  sheet: null,
} as const;

type View = Pick<
  GameStore,
  "selection" | "train" | "routeChoice" | "going" | "sheet"
>;

/** What stays selected after an action. */
function viewAfter(
  { selection, train, routeChoice, going, sheet: opened }: View,
  before: GameState,
  after: GameState,
): View {
  if (after.phase.kind === "gameOver")
    return { ...NOTHING_SELECTED, sheet: "score" };
  const working =
    !isBotTurn(after) && after.phase.kind === "turn" && !after.phase.upgraded;
  const sheet = opened === "workshop" && !working ? null : opened;
  const view = { selection, train, routeChoice, going, sheet };
  const settingUp = before.phase.kind !== "turn";
  const newSeat = before.current !== after.current;
  if (settingUp || (newSeat && !isBotTurn(after))) {
    const samePerson = viewerOf(before) === viewerOf(after);
    return { ...NOTHING_SELECTED, sheet: samePerson ? sheet : null };
  }
  if (selection?.kind === "ticket") {
    const found = findTicket(after, selection.ticket);
    if (!found) return { ...view, selection: null, going: false };
    if (found.player === null) return view;
    if (found.player !== after.current || isBotTurn(after))
      return { ...view, selection: null, going: false };
    return { ...view, train: found.train! };
  }
  if (selection?.kind === "track" && ownerOf(after, selection.track) !== null)
    return { ...view, selection: null };
  if (selection?.kind === "city") {
    const position = after.players[after.current]!.trains[train]?.position;
    if (position?.at === "city" && position.city === selection.city)
      return { ...view, selection: null, going: false };
  }
  return view;
}

export function createGameStore(options: {
  storage: Storage;
  newSeed: () => number;
}) {
  const { storage, newSeed } = options;
  const loaded = loadGame(storage);
  const saved = loaded.kind === "ok" ? loaded.save : null;

  return createStore<GameStore>((set, get) => {
    const apply = (
      game: GameState,
      action: Action,
      bots: BotMemory[],
    ): boolean => {
      const { state, error } = applyAction(game, action);
      if (error) {
        set({ notice: error.message, going: false });
        return false;
      }
      const { log, flags, floats } = get();
      let floatId = (floats.at(-1)?.id ?? -1) + 1;
      const money = floatsBetween(game, state, action).map((float) => ({
        ...float,
        id: floatId++,
      }));
      let id = (log.at(-1)?.id ?? -1) + 1;
      const news = changesBetween(game, state).map((change) => ({
        id: id++,
        round: game.round,
        change,
      }));
      const next = {
        game: state,
        bots,
        log: [...log, ...news].slice(-LOG_LIMIT),
        flags: flags.map((flag) =>
          flag !== null && findOffer(state, flag) ? flag : null,
        ),
      };
      set({
        ...next,
        ...viewAfter(get(), game, state),
        floats: [...floats, ...money].slice(-FLOAT_LIMIT),
        notice: null,
        saveFailed: !writeGame(storage, { ...next, state }),
      });
      return true;
    };

    /** Where Go stands now, if there is a route to follow. */
    const next = () => {
      const { game, train, selection, routeChoice } = get();
      const trip = game && tripFor(game, train, selection);
      return trip && nextMove(game, trip, routeChoice);
    };

    return {
      screen: saved ? "game" : "menu",
      game: saved?.state ?? null,
      bots: saved?.bots ?? [],
      log: saved?.log ?? [],
      flags: saved?.flags ?? [],
      floats: [],
      ...NOTHING_SELECTED,
      sheet: saved?.state.phase.kind === "gameOver" ? "score" : null,
      notice: null,
      saveFailed: false,
      refused: loaded.kind === "refused" ? loaded.message : null,

      newGame: (players) => {
        const seed = newSeed();
        const state = createGame({ seed, players });
        const bots = newMemories(seed, players.length);
        const flags = players.map(() => null);
        set({
          screen: "game",
          game: state,
          bots,
          log: [],
          flags,
          floats: [],
          ...NOTHING_SELECTED,
          notice: null,
          refused: null,
          saveFailed: !writeGame(storage, { state, bots, log: [], flags }),
        });
      },
      leave: () =>
        set({ screen: "menu", going: false, floats: [], sheet: null }),
      resume: () => {
        const { game } = get();
        if (!game) return;
        const over = game.phase.kind === "gameOver";
        set({ screen: "game", sheet: over ? "score" : null });
      },

      act: (action) => {
        const { game, bots } = get();
        if (!game || isBotTurn(game)) return false;
        set({ going: false });
        return apply(game, action, bots);
      },
      select: (tapped) => {
        const { game, train } = get();
        const ridable =
          game?.phase.kind === "turn" &&
          !isBotTurn(game) &&
          tapped?.kind === "track" &&
          ownerOf(game, tapped.track) !== null;
        const selection: Selection | null = ridable
          ? { kind: "city", city: farEnd(game, train, tapped.track) }
          : tapped;
        const found =
          game && selection?.kind === "ticket"
            ? findTicket(game, selection.ticket)
            : null;
        set({
          selection,
          train:
            found?.player === game?.current ? (found?.train ?? train) : train,
          going: false,
          notice: null,
        });
      },
      openSheet: (sheet) => set({ sheet }),
      selectTrain: (train) => {
        const { game, selection } = get();
        const found =
          game && selection?.kind === "ticket"
            ? findTicket(game, selection.ticket)
            : null;
        const elsewhere = found?.train != null && found.train !== train;
        set({
          train,
          selection: elsewhere ? null : selection,
          going: false,
          notice: null,
        });
      },
      flag: (ticket) => {
        const { game, bots, log, flags: old } = get();
        if (!game) return;
        const flags = old.with(viewerOf(game), ticket);
        const kept = writeGame(storage, { state: game, bots, log, flags });
        set({ flags, saveFailed: !kept });
      },
      chooseRoute: (routeChoice) => set({ routeChoice, going: false }),

      startGo: () => {
        const { game, going } = get();
        const move = next();
        if (!game || isBotTurn(game) || going || !move) return;
        if (move.action) set({ going: true, notice: null });
        else set({ notice: move.stop });
      },
      goStep: () => {
        const { game, bots, going } = get();
        if (!game || !going) return;
        const move = next();
        if (!move?.action) {
          set({ going: false });
          return;
        }
        if (apply(game, move.action, bots) && !next()?.action)
          set({ going: false });
      },

      botStep: () => {
        const { game, bots } = get();
        if (!game || !isBotTurn(game)) return;
        const { action, memory } = decide(game, bots[game.current]!);
        apply(game, action, bots.with(game.current, memory));
      },
      skipBots: () => {
        for (;;) {
          const { game, botStep } = get();
          if (!game || !isBotTurn(game)) return;
          botStep();
          if (get().game === game) return;
        }
      },
    };
  });
}
