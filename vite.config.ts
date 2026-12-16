/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// 出力は静的ファイルだけ（Vercel独自の機能は使わない）。
// そのため、あとで S3 + CloudFront に移すときも dist/ をそのまま置けばよい。
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/apple-touch-icon.png"],
      manifest: {
        name: "LoBic プログラムを1行ずつ追う練習",
        short_name: "LoBic",
        description: "基本情報技術者試験 科目B のアルゴリズムを、1行ずつ追いながら一緒に解く練習アプリ",
        lang: "ja",
        start_url: "/",
        display: "standalone",
        background_color: "#0D1016",
        theme_color: "#0D1016",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // 画面・問題データ・フォントの CSS まで端末に保存して、地下鉄でも動くようにする
        globPatterns: ["**/*.{js,css,html,png,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === "https://fonts.googleapis.com" || url.origin === "https://fonts.gstatic.com",
            handler: "CacheFirst",
            options: { cacheName: "google-fonts", expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
