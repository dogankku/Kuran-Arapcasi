import type { NextConfig } from "next";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

// GitHub Pages siteyi /Kuran-Arapcasi altında yayınlar; yerelde kök adres kullanılır.
const basePath = process.env.GITHUB_ACTIONS === "true" ? "/Kuran-Arapcasi" : "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  turbopack: { root: dirname(fileURLToPath(import.meta.url)) },
};

export default nextConfig;
