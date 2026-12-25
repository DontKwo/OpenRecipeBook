import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const packageJson = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const appVersion: string = process.env.APP_VERSION || packageJson.version;

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: null,
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest,pfb,ttf}"],
        globIgnores: ["recipe-photos/**", "social-preview.png"],
        navigateFallback: "index.html",
        runtimeCaching: [
          {
            urlPattern: /recipe-photos\/.*\.(?:png|webp|jpe?g)$/,
            handler: "CacheFirst",
            options: { cacheName: "sample-photos", expiration: { maxEntries: 60 } }
          }
        ]
      }
    })
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion)
  }
});
