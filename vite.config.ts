import { defineConfig } from "vite";

// Local web build of Triple Feature. Serves the web/ folder; imports the SAME
// tested game logic (src/game) and validated seed deck (src/data) the RN app will.
export default defineConfig({
  root: "web",
  server: { port: 5173, open: true },
  build: { outDir: "../dist-web", emptyOutDir: true },
});
