/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const frontendPort = Number(process.env.ACCOUNTABLE_FRONTEND_PORT ?? 5173);
const backendPort = Number(process.env.ACCOUNTABLE_BACKEND_PORT ?? 8000);
const openBrowser = process.env.ACCOUNTABLE_NO_OPEN !== "1";

// Pre-bundled when the dev server starts, so the first page load never triggers a re-optimise
// (which reloads the page and logs errors in the browser console).
const prebundle = [
  "react",
  "react-dom",
  "react-dom/client",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
  "react-router",
  "@tanstack/react-query",
  "@tanstack/react-table",
  "@dnd-kit/core",
  "@dnd-kit/sortable",
  "@dnd-kit/utilities",
  "recharts",
  "@radix-ui/react-dialog",
  "@radix-ui/react-alert-dialog",
  "@radix-ui/react-dropdown-menu",
  "@radix-ui/react-popover",
  "@radix-ui/react-checkbox",
  "@radix-ui/react-select",
  "react-hook-form",
  "@hookform/resolvers/zod",
  "zod",
  "lucide-react",
  "date-fns",
];

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: prebundle,
  },
  server: {
    host: "127.0.0.1",
    port: frontendPort,
    strictPort: true,
    open: openBrowser ? "/" : false,
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${backendPort}`,
        changeOrigin: false,
      },
    },
  },
  preview: {
    host: "127.0.0.1",
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
