import netlify from "@netlify/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  // No edge functions here, and the emulator fails with the cached Deno 2.9.
  plugins: [react(), tailwindcss(), netlify({ edgeFunctions: { enabled: false } })],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
