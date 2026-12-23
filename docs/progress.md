# 開発進捗

## Phase 1：基盤・UI（完了・確認待ち）

### 完了
- [x] Next.js 16.5 / TypeScript（strict）/ Tailwind CSS v4 プロジェクト作成
- [x] shadcn/ui 導入（button, badge, card, input, textarea, label, tabs, separator, progress, avatar, sheet）
- [x] テーマ（白基調・青／ネイビーのアクセント）、Noto Sans JP
- [x] 共通レイアウト（PC：サイドバー／スマホ：ヘッダー＋ボトムナビ）
- [x] 基本画面4つ＋企業詳細＋ログイン画面のUI（サンプルデータ表示）
- [x] Supabase接続の準備（ブラウザ／サーバー／proxy用クライアント、セッション更新）
- [x] 認証・アクセス制御（ログイン必須化、`ALLOWED_EMAILS`、ログアウト）
- [x] Supabase未設定時のデモモード
- [x] DBスキーマ（仕様書6章の全テーブル＋`ai_messages`）・RLS・非公開Storageのマイグレーション
- [x] セキュリティヘッダー・noindex・オープンリダイレクト対策
- [x] テスト：単体（Vitest）、DB/RLS（PGlite）、E2E（Playwright・PC/スマホ）
- [x] README・環境変数テンプレート

### 未実施・確認事項
- [ ] 実際のSupabaseプロジェクトへのマイグレーション適用と実ログイン確認（プロジェクト作成後に実施）
- [ ] Vercelへのデプロイ
- [ ] Supabase型生成（`supabase gen types`）への置き換え（Phase 2で実施予定）

## Phase 2：プロフィール・書類管理（未着手）
- プロフィール・職歴・スキル・希望条件の登録／編集（Supabase保存）
- PDF・Wordアップロード（非公開Storage）
- AIによる書類解析 → 抽出結果の確認・修正 → プロフィール反映
- 書類の保存・編集・削除

## Phase 3〜7（未着手）
仕様書9章のとおり。
