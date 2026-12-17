import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  allowedDevOrigins: ["10.50.34.168", "*.trycloudflare.com"],
};

export default nextConfig;
