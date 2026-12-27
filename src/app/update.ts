import { registerSW } from "virtual:pwa-register";
import { createStore } from "zustand/vanilla";
import { mayReload } from "../net/reload.ts";

/** Whether a newer version is downloaded and waiting. */
export const update = createStore<{ ready: boolean }>(() => ({ ready: false }));

/** Online, the new version is needed at once. */
let needed = false;

const activate = registerSW({
  onNeedRefresh: () => {
    if (needed) applyUpdate();
    else update.setState({ ready: true });
  },
});

/** Switches to the waiting version and reloads. */
export const applyUpdate = (): void => void activate();

/** For an online game on a server with another version of the app. */
export async function followServer(): Promise<void> {
  if (!mayReload(sessionStorage, Date.now())) return;
  if (update.getState().ready) return applyUpdate();
  needed = true;
  const worker = await navigator.serviceWorker?.getRegistration();
  await worker?.update();
  // One being installed calls `onNeedRefresh` when it is done.
  if (!worker?.installing && !worker?.waiting) location.reload();
}
