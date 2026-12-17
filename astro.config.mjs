// @ts-check
import { defineConfig } from "astro/config";
import preact from "@astrojs/preact";
import awsAmplify from "astro-aws-amplify";
import tailwindcss from "@tailwindcss/vite";

// The public URL of the app. Set APP_URL in the Amplify console for production;
// it is never stored in this repository.
const appUrl = (process.env.APP_URL ?? "http://localhost:4321").replace(/\/+$/, "");

export default defineConfig({
  site: appUrl,
  output: "server",
  adapter: awsAmplify(),
  integrations: [preact()],
  vite: {
    plugins: [tailwindcss()],
  },
});
