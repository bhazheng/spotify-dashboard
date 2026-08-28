import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "127.0.0.1:3000"],
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "date-fns",
      "motion",
      "@tensorflow/tfjs",
      "simple-statistics",
      "clsx",
      "tailwind-merge",
    ],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
