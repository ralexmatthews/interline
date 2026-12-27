import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const GROUND = "#eef0e4";
/** The server for online games, as started by `pnpm dev:mp`. */
const SERVER = `http://localhost:${process.env.SERVER_PORT ?? 8788}`;

/** Names each build, in the app and in dist/build-id.txt for the server. When
 * they differ, a new version was deployed and the app reloads. */
function buildId(): Plugin {
  let id = "dev";
  return {
    name: "build-id",
    config(_, { command }) {
      if (command === "build")
        id =
          process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ??
          `local-${Date.now()}`;
      return { define: { BUILD_ID: JSON.stringify(id) } };
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "build-id.txt", source: id });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    buildId(),
    VitePWA({
      // An update can refuse an old save, so it never loads mid-game by itself.
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        id: "/",
        name: "Interline",
        short_name: "Interline",
        description:
          "Haul loads across the country and buy the highways you drive.",
        start_url: "/",
        display: "standalone",
        background_color: GROUND,
        theme_color: GROUND,
        categories: ["games"],
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png}"],
        // Only the server can answer these.
        navigateFallbackDenylist: [/^\/(api|ws|healthz)/],
      },
    }),
  ],
  server: {
    proxy: { "/api": SERVER, "/ws": { target: SERVER, ws: true } },
  },
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ["{src,server}/**/*.test.ts"] },
});
