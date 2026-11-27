import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app is per-user and dynamic (it reads the session
  // cookie), so we opt out of Cache Components / Partial Prefetching and use
  // classic dynamic rendering. See docs/ARCHITECTURE.md.
  cacheComponents: false,
  partialPrefetching: false,
  // PGlite ships WASM + data files that must be loaded from node_modules at
  // runtime rather than bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
