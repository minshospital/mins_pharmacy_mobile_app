import type { NextConfig } from "next";

const config: NextConfig = {
  // The shared package ships TypeScript source, so Next compiles it with the app.
  transpilePackages: ["@minshospital/shared"],
  poweredByHeader: false,
  experimental: {
    // Manual invoice PDFs go through a server action; the invoices bucket caps files at 5 MB.
    serverActions: { bodySizeLimit: "6mb" },
  },
};

export default config;
