import type { NextConfig } from "next";

/**
 * セキュリティヘッダー（全ページ共通）
 * 個人情報を扱うため、クリックジャッキング・MIMEスニッフィング等を防止する。
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
];

const nextConfig: NextConfig = {
  // 全ページが認証済みユーザー専用の動的ページのため、Cache Components は使用しない
  // （シンプルさ優先。必要になった時点で導入を検討する）
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
