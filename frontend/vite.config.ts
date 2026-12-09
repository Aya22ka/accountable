/// <reference types="vitest/config" />
import http from "node:http";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const frontendPort = Number(process.env.ACCOUNTABLE_FRONTEND_PORT ?? 5173);
const backendPort = Number(process.env.ACCOUNTABLE_BACKEND_PORT ?? 8000);
const openBrowser = process.env.ACCOUNTABLE_NO_OPEN !== "1";

/**
 * End-to-end tests only (scripts/e2e-db.mjs sets ACCOUNTABLE_E2E_BACKEND_PORTS): each Playwright worker has a backend
 * of its own, and its requests name it in the x-accountable-backend header. Requests without the header, and every
 * request outside the tests, go through the ordinary proxy below.
 */
function e2eBackends(): Plugin | null {
  const ports = new Set((process.env.ACCOUNTABLE_E2E_BACKEND_PORTS ?? "").split(",").filter(Boolean).map(Number));
  if (ports.size === 0) return null;
  return {
    name: "accountable-e2e-backends",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const port = Number(req.headers["x-accountable-backend"]);
        if (!req.url?.startsWith("/api/") || !ports.has(port)) return next();
        const upstream = http.request(
          { host: "127.0.0.1", port, path: req.url, method: req.method, headers: req.headers },
          (reply) => {
            res.writeHead(reply.statusCode ?? 502, reply.headers);
            reply.pipe(res);
          },
        );
        upstream.on("error", (error) => {
          res.statusCode = 502;
          res.end(`Backend on port ${port}: ${error.message}`);
        });
        req.pipe(upstream);
      });
    },
  };
}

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
  plugins: [react(), e2eBackends()],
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
