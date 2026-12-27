import { pauseBefore } from "../src/app/table.ts";
import { statusOf } from "./room.ts";
import type { RoomData } from "./roomTypes.ts";

export type Clock = {
  now: () => number;
  setTimeout: (run: () => void, ms: number) => unknown;
  clearTimeout: (timer: unknown) => void;
};

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (timer) => clearTimeout(timer as NodeJS.Timeout),
};

/** Keeps bots playing and trucks moving. Each room waits for one step at most,
 * and every change to the room starts the wait over. */
export class Scheduler {
  private readonly clock: Clock;
  private readonly step: (code: string) => void;
  /** Multiplies every pause. Tests use 0. */
  private readonly scale: number;
  private readonly timers = new Map<string, unknown>();
  private stopped = false;

  constructor(options: {
    clock: Clock;
    step: (code: string) => void;
    scale?: number;
  }) {
    this.clock = options.clock;
    this.step = options.step;
    this.scale = options.scale ?? 1;
  }

  arm(room: RoomData): void {
    const { code, table } = room;
    this.cancel(code);
    if (this.stopped || !table || statusOf(room) !== "playing") return;
    const pause = pauseBefore(table);
    if (pause === null) return;
    const timer = this.clock.setTimeout(() => {
      this.timers.delete(code);
      this.step(code);
    }, pause * this.scale);
    this.timers.set(code, timer);
  }

  cancel(code: string): void {
    this.clock.clearTimeout(this.timers.get(code));
    this.timers.delete(code);
  }

  isWaiting(code: string): boolean {
    return this.timers.has(code);
  }

  stop(): void {
    this.stopped = true;
    for (const code of [...this.timers.keys()]) this.cancel(code);
  }
}
