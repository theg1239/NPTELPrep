import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  // A page fetched on hover stays good for the few minutes before it is opened.
  experimental: { staleTimes: { static: 300, dynamic: 120 } },
};

export default nextConfig;
