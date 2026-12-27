// `pnpm dev:mp`: the server for online games and Vite, together. Vite is open to
// the local network, so real phones can join.
import { spawn } from "node:child_process";

const VITE = "node_modules/vite/bin/vite.js";
const port = process.env.SERVER_PORT ?? "8788";
const env = { ...process.env, SERVER_PORT: port };

const children = [
  spawn(process.execPath, ["--watch", "server/index.ts"], {
    env: { ...env, PORT: port },
    stdio: "inherit",
  }),
  // Not through pnpm, which would live on when this is stopped.
  spawn(process.execPath, [VITE, "--host", ...process.argv.slice(2)], {
    env,
    stdio: "inherit",
  }),
];

const stop = (): void => {
  for (const child of children) child.kill();
};
// Neither is of use without the other.
for (const child of children) child.once("exit", stop);
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
