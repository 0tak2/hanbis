import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  // 공유 크롤러가 초기 HTML의 헤더에서 OG 메타데이터를 읽도록 한다.
  htmlLimitedBots: /.*/,
  transpilePackages: ['@hanbis/contracts'],
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
