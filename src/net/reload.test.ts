import { expect, it } from "vitest";
import { memoryStorage } from "../app/testStorage.ts";
import { mayReload, switchToNewest } from "./reload.ts";

it("reloads twice in a row at most, and never without counting", () => {
  const storage = memoryStorage();
  const minute = 60_000;
  expect(mayReload(storage, 0)).toBe(true);
  expect(mayReload(storage, 1)).toBe(true);
  expect(mayReload(storage, 2)).toBe(false);
  expect(mayReload(storage, 5 * minute)).toBe(true);
  const blocked = {
    ...memoryStorage(),
    setItem: () => {
      throw new Error("no");
    },
  };
  expect(mayReload(blocked, 0)).toBe(false);
});

/** A new version on its way in, that waits until it is told to take over. */
class NewWorker extends EventTarget {
  state = "installing";
  asked: unknown[] = [];
  become(state: string) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
  postMessage(message: unknown) {
    this.asked.push(message);
  }
}
const registration = (parts: {
  update?: () => Promise<unknown>;
  installing?: NewWorker;
  waiting?: NewWorker;
}) =>
  ({
    update: async () => {},
    installing: null,
    waiting: null,
    ...parts,
  }) as unknown as ServiceWorkerRegistration;

it("waits for a new version to be downloaded and in charge", async () => {
  const worker = new NewWorker();
  let done = false;
  const switching = switchToNewest(registration({ installing: worker })).then(
    () => (done = true),
  );
  await Promise.resolve();
  expect(worker.asked).toEqual([]);
  worker.become("installed");
  expect(worker.asked).toEqual([{ type: "SKIP_WAITING" }]);
  await Promise.resolve();
  expect(done).toBe(false);
  worker.become("activating");
  worker.become("activated");
  await switching;
  expect(done).toBe(true);
});

it("takes one that was already waiting, and goes on without one", async () => {
  const worker = new NewWorker();
  worker.state = "installed";
  const switching = switchToNewest(registration({ waiting: worker }));
  await Promise.resolve();
  await Promise.resolve();
  expect(worker.asked).toHaveLength(1);
  worker.become("activated");
  await switching;

  await switchToNewest(registration({}));
  const lost = () => Promise.reject(new Error("offline"));
  await switchToNewest(registration({ update: lost }));
});
