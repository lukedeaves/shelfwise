import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Shared look and components (../home-design), shipped as source
  transpilePackages: ["home-design"],
};

export default nextConfig;
