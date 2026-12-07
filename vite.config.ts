import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // アーティファクト版で使っていた SDK のうち、このアプリが必要な
      // 3関数だけをローカルのシムに差し替える（App.tsx は無改変で移植）。
      "@hatch/space-sdk/client": fileURLToPath(
        new URL("./src/hatch-shims.ts", import.meta.url),
      ),
    },
  },
  build: {
    outDir: "dist",
  },
});
