import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    // The service worker reads the manifest at install to precache
    // every hashed JS/CSS chunk (lazy tabs included) for offline use.
    manifest: true,
    reportCompressedSize: false,
  },
  server: {
    port: 5173,
  },
});
