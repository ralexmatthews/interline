import type { Clock } from "../scheduler.ts";

export type FakeClock = Clock & {
  /** Runs what is due on the way, and what that starts. */
  advance: (ms: number) => void;
};

export function createFakeClock(start = 1_000_000): FakeClock {
  let time = start;
  let ids = 0;
  const timers = new Map<unknown, { at: number; run: () => void }>();
  return {
    now: () => time,
    setTimeout: (run, ms) => {
      timers.set(++ids, { at: time + ms, run });
      return ids;
    },
    clearTimeout: (timer) => void timers.delete(timer),
    advance: (ms) => {
      const end = time + ms;
      for (;;) {
        const [next] = [...timers]
          .filter(([, { at }]) => at <= end)
          .toSorted(([, a], [, b]) => a.at - b.at);
        if (!next) break;
        const [id, { at, run }] = next;
        timers.delete(id);
        time = at;
        run();
      }
      time = end;
    },
  };
}
