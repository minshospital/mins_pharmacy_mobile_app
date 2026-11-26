import type { NextConfig } from "next";

const config: NextConfig = {
  // The shared package ships TypeScript source, so Next compiles it with the app.
  transpilePackages: ["@minshospital/shared"],
  poweredByHeader: false,
};

export default config;
