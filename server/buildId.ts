import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Which build of the app is served, as written by vite.config.ts. An app of
 * another build knows to reload. */
export function readBuildId(distDir: string): string {
  try {
    return readFileSync(join(distDir, "build-id.txt"), "utf8").trim() || "dev";
  } catch {
    return "dev";
  }
}
