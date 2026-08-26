import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost", "127.0.0.1:3000", "localhost:3000"],
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "date-fns", "motion"],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
