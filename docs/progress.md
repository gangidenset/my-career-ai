# 開発進捗

## Phase 1：基盤・UI（完了）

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
- [ ] Supabase型生成（`supabase gen types`）への置き換え（Phase 2では手書きの型 `src/types/database.ts` を使用）

## Phase 2：プロフィール・書類管理（完了・確認待ち）

### 完了
- [x] プロフィール登録・編集（基本情報・希望条件）— Supabase `profiles` に保存
- [x] 職歴・学歴の登録／編集／削除、スキル・資格の登録／編集／削除
- [x] PDF・Word（.docx）アップロード（非公開Storage・本人フォルダ・10MBまで）、サーバー側での形式・サイズ検証
- [x] テキスト抽出（PDF：unpdf、.docx：mammoth）。旧形式 .doc・画像PDFは「抽出不可」と表示
- [x] AIによる書類解析（Claude API・構造化出力）。送信前に連絡先情報を伏せ字化、ボタン操作時のみ実行
- [x] 解析結果の確認画面：項目ごとに選択・修正してからプロフィールへ反映（重複スキルはスキップ）
- [x] 書類の名前・種類の変更、ダウンロード（署名付きURL・60秒）、削除（元ファイルも削除）
- [x] 操作履歴（`activity_logs`）への記録
- [x] デモモードでは閲覧のみ（編集・アップロード不可）
- [x] マイグレーション追加：`20261223000200_document_parsing.sql`
- [x] テスト：単体（検証・ファイル判定・抽出・伏せ字化・AI応答処理・反映ロジック）、PGlite、統合（PostgreSQL + PostgREST で Server Action と RLS を検証）、E2E

### 未実施・確認事項
- [ ] 実際のSupabaseプロジェクトでの動作確認（ログイン後の編集・アップロード・ダウンロード）
- [ ] 実際の Claude API での解析確認（APIキー設定後。開発環境からは API に接続できないためテストは模擬応答で実施）
- [ ] ログイン後の画面（編集ダイアログ・解析結果確認画面）の目視確認（Supabase Auth が必要なため未実施）
- [ ] 旧形式Word（.doc）のテキスト抽出（保存・ダウンロードは可能）
- [ ] 画像PDF（スキャン）のOCR
- [ ] 書類の版管理（`document_versions`）は Phase 4（書類作成）で使用予定
- [ ] データのエクスポート・一括削除（仕様書8章、時期未定）

## Phase 3〜7（未着手）
仕様書9章のとおり。
