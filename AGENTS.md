<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project rules (My Career AI)

- 開発仕様・進捗は `README.md` と `docs/progress.md` を参照。フェーズ単位で進め、本人の確認なしに次フェーズへ進まない。
- ダミーデータは `src/lib/sample-data/` のみに置き、表示画面には `<SampleDataNotice />` を出す。
- 選考ステータスを変更する場合は `src/lib/constants/application-status.ts` と DB enum の両方を更新する（テストで一致を検証）。
- 秘密情報は環境変数で管理し、`NEXT_PUBLIC_` を付けない。
- 変更後は `npm run check` と `npm run test:e2e` を実行する。
