import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import tls from "node:tls";
import { createServer } from "./server";

// Sandboxes behind a TLS-inspecting proxy (e.g. the E2B preview environment)
// present their own CA. Node does not consult the OS trust store, so host it
// from NODE_EXTRA_CA_CERTS when the shell provides it. This lets the dev server
// reach snapshots/relays over HTTPS instead of failing with
// UNABLE_TO_VERIFY_LEAF_SIGNATURE.
const extraCaFile = process.env.NODE_EXTRA_CA_CERTS;
if (extraCaFile) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ca = require("node:fs").readFileSync(extraCaFile, "utf8");
    const existing = typeof tls.getCACertificates === "function" ? tls.getCACertificates("default") : [];
    tls.setDefaultCACertificates([...existing, ca]);
  } catch (err) {
    console.warn("[vite] could not load extra CA:", (err as Error)?.message);
  }
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: true,
    // Allow preview hosts (sandbox proxies, e2b, tunnelling domains)
    allowedHosts: true,
    hmr: {
      // Let the browser compute the HMR host from the preview URL
      clientPort: 443,
      protocol: "wss",
    },
    fs: {
      allow: ["./client", "./shared", "index.html", "./node_modules"],
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "server/**"],
    },
  },
  build: {
    outDir: "dist/spa",
  },
  plugins: [react(), expressPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./client"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
}));

function expressPlugin(): Plugin {
  return {
    name: "express-plugin",
    apply: "serve", // Only apply during development (serve mode)
    configureServer(server) {
      const app = createServer();

      // Add Express app as middleware to Vite dev server
      server.middlewares.use(app);
    },
  };
}
