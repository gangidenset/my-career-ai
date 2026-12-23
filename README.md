# My Career AI

自分専用のAI転職エージェント（個人利用版）。
転職活動の調査・分析・書類作成・求人管理・面接対策・進捗管理を一元化します。

> 現在の状態：**Phase 2（プロフィール・書類管理）完了・確認待ち**。
> ホーム・求人管理・AI相談は引き続きサンプルデータ表示です（Phase 3 以降で実データ化）。
> 進捗の詳細は [docs/progress.md](docs/progress.md) を参照。

## 技術スタック

| 分類 | 技術 |
|---|---|
| フレームワーク | Next.js 16.5（App Router / Turbopack） |
| 言語 | TypeScript（strict） |
| UI | Tailwind CSS v4 / shadcn/ui（new-york）/ lucide-react |
| DB・認証・ファイル | Supabase（PostgreSQL / Auth / Storage）※ `@supabase/ssr` |
| 入力検証 | zod |
| AI | Claude API（`@anthropic-ai/sdk`）※ 書類解析のみ（Phase 2） |
| 書類のテキスト抽出 | unpdf（PDF）/ mammoth（Word .docx） |
| テスト | Vitest（単体・DB・統合）/ Playwright（E2E）/ PGlite・PostgreSQL + PostgREST（マイグレーション・RLS検証） |
| デプロイ | Vercel（予定） |

## 画面構成

| パス | 画面 | 内容 |
|---|---|---|
| `/` | ホーム | 主要指標・進捗・AIからの提案・今日のタスク・活動履歴 |
| `/agent` | AI転職エージェント（中心機能） | 相談モード6種・相談例・入力欄・AIが参照する情報 |
| `/jobs` | 求人・企業管理 | 選考段階での絞り込み・企業カード一覧 |
| `/jobs/[id]` | 企業詳細 | 選考ステップ・求人情報・企業研究・AI分析・面接・メモ |
| `/profile` | プロフィール・書類 | 基本情報・職歴/学歴・スキル/資格・希望条件の登録/編集、書類のアップロード・AI解析 |
| `/profile/documents/[id]/review` | 解析結果の確認 | AIの抽出結果を選択・修正してプロフィールに反映 |
| `/profile/documents/[id]/download` | （ダウンロード） | 本人確認後、60秒有効の署名付きURLへリダイレクト |
| `/login` | ログイン | メールアドレス＋パスワード（Supabase Auth） |

- PC（768px以上）：左サイドバー
- スマートフォン：上部ヘッダー＋下部ボトムナビ（AI相談を強調表示）

## 起動方法

前提：Node.js 20.9 以上（開発環境は Node.js 22）

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

http://localhost:3000 を開きます。

### デモモード

`.env.local` の Supabase 設定が空の場合、**デモモード**で起動します。

- ログイン不要で全画面を閲覧できます
- 表示されるのはすべて `src/lib/sample-data` の**架空のサンプルデータ**です（画面に「サンプルデータを表示中」と表示）
- 実データは一切保存・表示されません
- プロフィールの編集・書類のアップロードはできません（ボタンは表示されません）

## 環境変数

`.env.example` をコピーして `.env.local` を作成します（`.env.local` は Git 管理外）。

| 変数 | 必須 | 公開範囲 | 説明 |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase利用時 | ブラウザ | Supabase プロジェクトURL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase利用時 | ブラウザ | Publishable key（`sb_publishable_...`）または anon key。RLSで保護されるため公開可 |
| `ALLOWED_EMAILS` | 推奨 | サーバーのみ | ログインを許可するメールアドレス（カンマ区切り）。本人のアドレスのみ設定 |
| `ANTHROPIC_API_KEY` | AI解析を使う場合 | サーバーのみ | Claude API キー。未設定でもプロフィール登録・書類アップロードは利用可能（「AIで解析」が無効になる）。`NEXT_PUBLIC_` を付けないこと |

`service_role` / secret key はアプリでは使用しません。Vercel では Project Settings > Environment Variables に同じ値を設定します。

## Supabase のセットアップ

1. [Supabase](https://supabase.com) でプロジェクトを作成
2. **SQL Editor** で以下を順に実行（または Supabase CLI で `supabase db push`）
   - `supabase/migrations/20261223000000_initial_schema.sql`（テーブル・RLS）
   - `supabase/migrations/20261223000100_storage.sql`（非公開バケット `documents`）
   - `supabase/migrations/20261223000200_document_parsing.sql`（書類のテキスト抽出・AI解析の状態管理）
3. **Authentication > Sign In / Providers**
   - Email プロバイダを有効化
   - **「Allow new users to sign up」をオフ**（本人以外の新規登録を防ぐ）
4. **Authentication > Users > Add user** で本人のアカウントを作成（パスワード設定）
5. Project Settings > API の URL と Publishable key を `.env.local` に設定し、`ALLOWED_EMAILS` に本人のアドレスを設定
6. `npm run dev` → `/login` でログイン

## データベース

すべてのテーブルに `user_id`（所有者）・`created_at`・`updated_at` を持たせ、RLS で本人の行のみ操作可能にしています（将来の複数ユーザー対応を見据えた構造）。

| テーブル | 内容 |
|---|---|
| `profiles` | 基本情報・希望条件 |
| `career_histories` | 学歴・職歴・業務経験 |
| `skills` | 技術スキル・資格・習熟度 |
| `documents` | 履歴書・職務経歴書などのファイル情報 |
| `document_versions` | 書類の変更履歴（AI作成／本人作成・最終確定フラグ） |
| `companies` | 企業情報 |
| `job_postings` | 求人情報・URL・募集条件 |
| `applications` | 企業ごとの応募・選考状況（10ステータス） |
| `interviews` | 面接日時・質問・回答・振り返り |
| `ai_conversations` / `ai_messages` | AIとの会話（会話単位とメッセージ単位） |
| `ai_analysis` | キャリア分析・求人分析・企業研究の結果、本人の評価・修正 |
| `tasks` | タスク・期限・完了状況 |
| `activity_logs` | 操作履歴（追記専用・更新不可） |

## プロフィール・書類管理（Phase 2）

### 書類アップロードの流れ

1. ブラウザから非公開バケット `documents` の本人フォルダ（`{user_id}/{ランダムUUID}.pdf` など）へ直接アップロード
   （Storage の RLS で本人フォルダ以外には書き込めない。元のファイル名はパスに含めず、DBにのみ保存）
2. Server Action `registerDocument` がサーバー側で**ファイルの中身（先頭バイト）とサイズを検証**し、不正なら削除
3. テキストを抽出して `documents.extracted_text` に保存（PDF・.docx。旧形式 .doc とスキャン画像PDFは抽出不可と表示）
4. 元ファイルはそのまま保管し、ダウンロード・削除が可能

### AIによる書類解析

- 書類ごとの「AIで解析」ボタンを押したときだけ Claude API を呼び出します（自動では送信しません）
- **送信前にメールアドレス・電話番号・郵便番号・URLを伏せ字に置き換えます**（AIに送る情報の最小化）
- 抽出結果（氏名・年齢・居住地・職歴/学歴・スキル/資格）は `documents.extracted_data` に保存するだけで、**プロフィールには自動反映しません**
- 「解析結果を確認」画面で項目ごとに反映するか選び、内容を修正してから反映します
  - 登録済みの基本情報は選んだ場合のみ上書き／同名のスキルは重複登録しない／登録済みと思われる職歴は初期状態で選択解除
- 使用モデル：Claude Opus 5.6（`src/lib/ai/config.ts` の `AI_MODEL`）
  - このモデルは **30日間のデータ保持が必要** です（ゼロデータ保持の契約では使えません）
  - 安全上の理由でモデルが応答を拒否した場合に、別モデルで自動再試行する**サーバー側フォールバック**を有効にしています（`fallbacks: "default"`）
  - 応答が途中で切れた・形式に合わない場合は結果を保存せず、エラーとして表示します
- 料金はAPIの従量課金です（解析1回ごとに発生）

## セキュリティ

- APIキー等はすべて環境変数で管理し、Git にコミットしない（`.env*` は `.gitignore` 済み、`.env.example` のみ管理）
- 認証：`src/proxy.ts` で全ページのセッションを確認し、未ログインは `/login` へ。さらにサーバー側（`src/lib/auth.ts`）で `getUser()` による検証と `ALLOWED_EMAILS` の照合を実施
- 認可：Supabase RLS により本人のデータのみアクセス可能。匿名ロールの権限は剥奪
- Storage：`documents` バケットは非公開。`{user_id}/` フォルダ単位でアクセス制御
- ログイン後の遷移先はアプリ内パスのみ許可（オープンリダイレクト対策）
- 入力値は zod で検証（Server Action ではクライアントの値を信用せず、サーバー側で再検証）
- アップロードファイルはサーバー側で形式（マジックナンバー）・サイズを検証。保存パスは本人フォルダかつUUID形式のみ許可
- 書類のダウンロードは本人確認後に60秒有効の署名付きURLを発行
- AIに送る書類テキストから連絡先情報を伏せ字化。書類内の指示文には従わないようAIに指示
- 操作履歴（プロフィール更新・書類のアップロード/解析/反映/削除）を `activity_logs` に記録
- セキュリティヘッダー（`X-Frame-Options: DENY` ほか）を付与、`X-Powered-By` は無効化
- 検索エンジンにインデックスさせない（`noindex`）
- 認証が必要なページは常に動的描画（キャッシュさせない）

## コマンド

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバー |
| `npm run build` / `npm start` | 本番ビルド／起動 |
| `npm run lint` | ESLint |
| `npm run typecheck` | ルート型生成＋TypeScript型チェック |
| `npm test` | 単体テスト＋DBマイグレーション/RLSテスト（Vitest + PGlite） |
| `npm run test:integration` | Server Action の統合テスト（PostgreSQL + PostgREST が必要。下記参照） |
| `npm run test:e2e` | ビルド後に E2E テスト（Playwright・PC/スマホ） |
| `npm run check` | lint + typecheck + test |

E2E テストを初めて実行する場合は Chromium が必要です：`npx playwright install chromium`

### 統合テスト（任意）

プロフィール・書類の Server Action を、マイグレーションを適用した実際の PostgreSQL（RLS有効）と PostgREST に対して実行します。
Storage と Claude API はテスト用の代替実装を使うため、APIキーや外部通信は不要です。
PostgreSQL 15 以上と [PostgREST](https://github.com/PostgREST/postgrest/releases) が必要です（Linux向けスクリプト）。

```bash
eval "$(scripts/integration-db.sh start)"
```

```bash
npm run test:integration
```

```bash
scripts/integration-db.sh stop
```

## ディレクトリ構成

```
src/
  app/
    (app)/              ログイン後の画面（共通レイアウト：サイドバー／ボトムナビ）
      page.tsx          ホーム
      agent/            AI転職エージェント
      jobs/             求人・企業管理（[id] = 企業詳細）
      profile/          プロフィール・書類（actions.ts / document-actions.ts = Server Actions、
                        documents/[id]/review = 解析結果の確認、documents/[id]/download = ダウンロード）
    login/              ログイン画面・Server Actions
  components/
    ui/                 shadcn/ui コンポーネント
    layout/             サイドバー・ボトムナビ・ヘッダー
    common/             ページ見出し・サンプル表示・準備中ボタン
    agent/ jobs/ profile/  画面固有コンポーネント（profile = 編集ダイアログ・アップロード・解析結果確認）
  lib/
    supabase/           Supabaseクライアント（ブラウザ／サーバー／proxy）
    auth.ts             認証確認（Data Access Layer）
    data/               DB読み書き（プロフィール取得・操作履歴）
    validation/         入力検証（zod）
    documents/          ファイル形式判定・テキスト抽出・解析結果の反映
    ai/                 Claude API（設定・書類解析・送信前の伏せ字化）
    env.ts              環境変数の検証
    constants/          選考ステータス定義
    sample-data/        ★サンプルデータ（ダミー）はここだけに置く
  types/                ドメイン型・DB型（database.ts）
  proxy.ts              全リクエストの認証チェック（旧 middleware）
supabase/migrations/    DBスキーマ・RLS・Storage
tests/                  unit / db（PGlite）/ integration（PostgreSQL + PostgREST）/ e2e
scripts/integration-db.sh  統合テスト用DBの起動・停止
docs/progress.md        実装済み・未実装の記録
```

## ダミーデータと実データの区別

- ダミーデータは `src/lib/sample-data/` のみに置き、企業名・氏名には「（架空）」「（サンプル）」を付ける
- サンプルを表示する画面には `<SampleDataNotice />` を必ず表示する
- ログイン時、プロフィール・書類画面は Supabase の実データを表示（デモモードではサンプルを表示）
- ホーム・求人管理・AI相談は Phase 3 以降で実データに置き換える（現在はサンプル表示）
