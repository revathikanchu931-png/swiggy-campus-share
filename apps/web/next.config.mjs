import process from "node:process";

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.CAMPUS_SHARE_NEXT_DIST_DIR ?? ".next",
  experimental: { instrumentationHook: true },
  transpilePackages: ["@campus-share/core", "@campus-share/db", "@campus-share/mcp"],
  webpack(config) {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
      ".jsx": [".tsx", ".jsx"],
    };
    return config;
  },
};
export default nextConfig;
