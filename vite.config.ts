import netlify from "@netlify/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

// The Netlify plugin takes env vars from the linked Netlify site or the shell, not from .env,
// so load .env into the local functions' process.env. Server side only: the browser bundle
// still only sees VITE_-prefixed variables, and there are none.
for (const [key, value] of Object.entries(loadEnv("development", process.cwd(), "")))
  if (process.env[key] === undefined) process.env[key] = value;

export default defineConfig({
  // No edge functions here, and the emulator fails with the cached Deno 2.9.
  plugins: [react(), tailwindcss(), netlify({ edgeFunctions: { enabled: false } })],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
