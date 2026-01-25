import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    // !! UYARI !!
    // Projende tip hataları olsa bile build almaya devam eder.
    ignoreBuildErrors: true,
  },
  // Vercel'deki Buffer hatalarını önlemek için önceki webpack ayarı:
  webpack: (config) => {
    config.resolve.fallback = { fs: false, os: false, path: false };
    return config;
  },
};

export default nextConfig;
