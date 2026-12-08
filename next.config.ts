import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships a WASM build of Postgres; load it from node_modules at runtime
  // instead of bundling it.
  serverExternalPackages: ["@electric-sql/pglite"],
  // SQL migrations are read from disk when the server starts.
  outputFileTracingIncludes: {
    "/**": ["./drizzle/**"],
  },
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
