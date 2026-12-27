const KEY = "interline.reloads";
const WINDOW_MS = 5 * 60_000;
const MOST = 2;

/** Whether to reload to get in step with the server. A few times in a row did
 * not help means that another will not either. */
export function mayReload(storage: Storage, now: number): boolean {
  try {
    const saved: unknown = JSON.parse(storage.getItem(KEY) ?? "[]");
    const recent = (Array.isArray(saved) ? saved : []).filter(
      (at) => typeof at === "number" && now - at < WINDOW_MS,
    );
    if (recent.length >= MOST) return false;
    storage.setItem(KEY, JSON.stringify([...recent, now]));
    return true;
  } catch {
    // Without a count it could go on for good.
    return false;
  }
}

type Registration = Pick<
  ServiceWorkerRegistration,
  "update" | "installing" | "waiting"
>;

/** Downloads the newest version and lets it take over, so the next load of the
 * page gets it. A page from before there was a service worker is not told when
 * that happens, so this follows the worker itself. */
export async function switchToNewest(from: Registration): Promise<void> {
  try {
    await from.update();
  } catch {
    // The connection was lost again. The old version has to do.
    return;
  }
  const worker = from.installing ?? from.waiting;
  if (!worker) return;
  await new Promise<void>((resolve) => {
    const next = () => {
      if (worker.state === "installed")
        worker.postMessage({ type: "SKIP_WAITING" });
      if (worker.state === "activated" || worker.state === "redundant")
        resolve();
    };
    worker.addEventListener("statechange", next);
    next();
  });
}
