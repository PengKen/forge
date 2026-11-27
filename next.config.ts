import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// 与 lib/base-path.ts 保持一致。next.config 不能直接 import 这个 .ts 模块，
// 当前环境的 SWC 原生包加载失败后，Node 解析不到不带扩展名的 TypeScript 文件。
const basePath = process.env.NODE_ENV === "production" ? "/atoms" : "";

const localAddresses = Object.values(networkInterfaces())
  .flat()
  .flatMap((item) => (item?.family === "IPv4" ? [item.address] : []));

const nextConfig: NextConfig = {
  basePath,
  output: "standalone",
  allowedDevOrigins: ["127.0.0.1", ...localAddresses],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
