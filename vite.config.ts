import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  optimizeDeps: { include: ["jszip"] },
  server: { port: 4030, strictPort: true },
  worker: { format: "es" },
});
