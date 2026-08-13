import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@fls/config": path.resolve(__dirname, "../../packages/config/src/index.ts"),
      "@fls/sim-core": path.resolve(__dirname, "../../packages/sim-core/src/index.ts"),
      "@fls/input": path.resolve(__dirname, "../../packages/input/src/index.ts"),
      "@fls/lesson-engine": path.resolve(__dirname, "../../packages/lesson-engine/src/index.ts"),
      "@fls/progress": path.resolve(__dirname, "../../packages/progress/src/index.ts"),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
