import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // One cached document serves every user agent. Keep canonical links in its head.
  htmlLimitedBots: /.*/,
  images: { unoptimized: true },
  // The Worker keeps shared pages for an hour. This cache never ends, so it would hide new course data.
  cacheMaxMemorySize: 0,
  // A page fetched on hover stays good for the few minutes before it is opened.
  experimental: { staleTimes: { static: 300, dynamic: 120 } },
};

export default nextConfig;
