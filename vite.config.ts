import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const GROUND = "#eef0e4";

export default defineConfig({
  plugins: [
    react(),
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
      workbox: { globPatterns: ["**/*.{js,css,html,svg,png}"] },
    }),
  ],
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ["src/**/*.test.ts"] },
});
