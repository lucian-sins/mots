// @ts-check
import { defineConfig } from "astro/config";
import preact from "@astrojs/preact";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";

// The public URL of the app. Set APP_URL in the Vercel project for production;
// it is never stored in this repository.
const appUrl = (process.env.APP_URL ?? "http://localhost:4321").replace(/\/+$/, "");

export default defineConfig({
  site: appUrl,
  output: "server",
  adapter: vercel(),
  prefetch: {
    prefetchAll: true,
    // "tap": a page is fetched when a link is pressed, not for every link the pointer passes over
    // (hovering a deck link used to start the whole deck-page query cascade without a click).
    defaultStrategy: "tap",
  },
  integrations: [preact()],
  vite: {
    plugins: [tailwindcss()],
  },
});
