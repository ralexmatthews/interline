import { registerSW } from "virtual:pwa-register";
import { createStore } from "zustand/vanilla";
import { mayReload, switchToNewest } from "../net/reload.ts";

/** Whether a newer version is downloaded and waiting. */
export const update = createStore<{ ready: boolean }>(() => ({ ready: false }));

const activate = registerSW({
  onNeedRefresh: () => update.setState({ ready: true }),
});

/** Switches to the waiting version and reloads. */
export const applyUpdate = (): void => void activate();

/** For an online game on a server with another version of the app. */
export async function followServer(): Promise<void> {
  if (!mayReload(sessionStorage, Date.now())) return;
  const worker = await navigator.serviceWorker?.getRegistration();
  if (worker) await switchToNewest(worker);
  location.reload();
}
