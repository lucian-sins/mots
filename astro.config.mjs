// @ts-check
import { defineConfig } from "astro/config";
import preact from "@astrojs/preact";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";

// The public URL of the app. Set APP_URL in the Vercel project for production;
// it is never stored in this repository.
const appUrl = (process.env.APP_URL ?? "http://localhost:4321").replace(/\/+$/, "");
const build = (process.env.VERCEL_GIT_COMMIT_SHA ?? Date.now().toString(36)).slice(0, 12);

export default defineConfig({
  site: appUrl,
  output: "server",
  adapter: vercel(),
  // Pages of the app are fetched on press by src/scripts/pages.ts, not by Astro's prefetch.
  prefetch: false,
  integrations: [preact()],
  vite: {
    plugins: [tailwindcss()],
    // Every page names its build, so that a page of a newer version is loaded whole instead of
    // being put into a document that runs the old scripts.
    define: { __MOTS_BUILD__: JSON.stringify(build) },
    build: {
      // Scripts are always files, never pasted into the page. The app stays in one document while its
      // pages change, and that document's security policy only allows the inline scripts it came with.
      assetsInlineLimit: (file) => (/\.m?js$/.test(file) ? false : undefined),
    },
  },
});
