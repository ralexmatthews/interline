import { registerSW } from "virtual:pwa-register";
import { createStore } from "zustand/vanilla";

/** Whether a newer version is downloaded and waiting. */
export const update = createStore<{ ready: boolean }>(() => ({ ready: false }));

const activate = registerSW({
  onNeedRefresh: () => update.setState({ ready: true }),
});

/** Switches to the waiting version and reloads. */
export const applyUpdate = (): void => void activate();
