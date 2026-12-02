import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "TAURI_");
  const host = env.TAURI_DEV_HOST;

  return {
    plugins: [react()],
    clearScreen: false,
    build: {
      rolldownOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes("node_modules/d3-force")) {
              return "graph-layout";
            }
            if (
              id.includes("node_modules/@codemirror/lang-markdown") ||
              id.includes("node_modules/@codemirror/language") ||
              id.includes("node_modules/@lezer/")
            ) {
              return "codemirror-lang";
            }
            if (id.includes("node_modules/@codemirror/")) {
              return "codemirror-core";
            }
            if (
              id.includes("node_modules/marked") ||
              id.includes("node_modules/dompurify")
            ) {
              return "markdown-sanitizer";
            }
            if (id.includes("node_modules/@dnd-kit/")) {
              return "board-dnd";
            }
            if (
              id.includes("node_modules/react") ||
              id.includes("node_modules/zustand")
            ) {
              return "react-vendor";
            }
            return undefined;
          },
        },
      },
    },
    server: {
      port: 1420,
      strictPort: true,
      host: host || false,
      hmr: host
        ? {
            protocol: "ws",
            host,
            port: 1421,
          }
        : undefined,
      watch: {
        ignored: ["**/src-tauri/**"],
      },
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "./tests/unit/setup.ts",
      include: ["tests/unit/**/*.test.{ts,tsx}"],
    },
  };
});
