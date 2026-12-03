import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Development only: the route badge defaults to the bottom-left, which is where the board's
  // zoom controls live, so it would sit on top of them.
  devIndicators: { position: "bottom-right" },
  async headers() {
    return [
      {
        // The page where a person allows an app (Claude, a coding agent) to use their boards. It must not be shown inside
        // another website, is never cached, and holds a request id in its address that other websites must not see.
        source: "/oauth/consent",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cache-Control", value: "no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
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
