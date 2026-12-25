import type { MetadataRoute } from "next";

/** スマホの「ホーム画面に追加」で使う情報 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "My Career AI",
    short_name: "Career AI",
    description: "自分専用のAI転職エージェント",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
