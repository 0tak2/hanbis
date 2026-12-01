import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Share crawlers need OG metadata in the initial HTML head.
  htmlLimitedBots: /.*/,
  transpilePackages: ['@hanbis/contracts'],
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
