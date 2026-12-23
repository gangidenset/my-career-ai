import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" はNext.jsのサーバー環境以外で読み込むとエラーになるため、テストでは空モジュールに置き換える
      "server-only": fileURLToPath(new URL("./tests/support/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    testTimeout: 30_000,
    projects: [
      // 単体テスト・DBスキーマテスト（PGlite）：外部サービス不要
      { extends: true, test: { name: "unit", include: ["tests/unit/**/*.test.ts", "tests/db/**/*.test.ts"] } },
      // 統合テスト：scripts/integration-db.sh で起動した PostgreSQL + PostgREST を使用
      { extends: true, test: { name: "integration", include: ["tests/integration/**/*.test.ts"], fileParallelism: false } },
    ],
  },
});
