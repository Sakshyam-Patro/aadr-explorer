/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // CI runs typecheck + tests separately; don't let lint config gate the build.
  eslint: { ignoreDuringBuilds: true },
  // deck.gl ships ESM; let Next transpile the workspace packages cleanly.
  transpilePackages: [
    "@deck.gl/core",
    "@deck.gl/layers",
    "@deck.gl/react",
    "@deck.gl/extensions",
    "@deck.gl/mapbox",
  ],
  webpack: (config) => {
    // duckdb-wasm references node's fs/worker_threads in its universal build; stub them in the browser.
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      worker_threads: false,
    };
    return config;
  },
};

export default nextConfig;
