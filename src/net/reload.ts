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
