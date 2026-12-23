# My Career AI

自分専用のAI転職エージェント（個人利用版）。
転職活動の調査・分析・書類作成・求人管理・面接対策・進捗管理を一元化します。

> 現在の状態：**Phase 3（AI転職エージェント）完了・確認待ち**。
> ホーム・求人管理は引き続きサンプルデータ表示です（Phase 4・6 で実データ化）。
> 進捗の詳細は [docs/progress.md](docs/progress.md) を参照。

## 技術スタック

| 分類 | 技術 |
|---|---|
| フレームワーク | Next.js 16.5（App Router / Turbopack） |
| 言語 | TypeScript（strict） |
| UI | Tailwind CSS v4 / shadcn/ui（new-york）/ lucide-react |
| DB・認証・ファイル | Supabase（PostgreSQL / Auth / Storage）※ `@supabase/ssr` |
| 入力検証 | zod |
| AI | **標準：任意のAIに貼り付けるプロンプトを出力**（ChatGPT・Gemini・Claude など。アプリからAIへは送信しない）。任意：Claude API（`@anthropic-ai/sdk`）を設定するとアプリから直接呼び出し |
| 回答の表示 | react-markdown + remark-gfm（HTMLは描画しない） |
| 書類のテキスト抽出 | unpdf（PDF）/ mammoth（Word .docx） |
| テスト | Vitest（単体・DB・統合）/ Playwright（E2E）/ PGlite・PostgreSQL + PostgREST（マイグレーション・RLS検証） |
| デプロイ | Vercel（予定） |

## 画面構成

| パス | 画面 | 内容 |
|---|---|---|
| `/` | ホーム | 主要指標・進捗・AIからの提案・今日のタスク・活動履歴 |
| `/agent` | AI転職エージェント（中心機能） | AIとの相談（6モード・ストリーミング）、相談履歴、キャリア分析の実行 |
| `/agent?c=[id]` | 相談の続き | 保存済みの会話を表示して続きを相談 |
| `/agent/analyses/[id]` | キャリア分析 | 分析結果（セクション表示）と本人の評価・修正コメント |
| `/jobs` | 求人・企業管理 | 選考段階での絞り込み・応募先カード一覧（適合度・次の予定） |
| `/jobs/new` | 求人を登録 | 求人URLの読み込み（自動入力／AIで読み取り）・手動入力 |
| `/jobs/search` | AI求人検索 | 希望条件からプロンプトを作成し、AIの検索結果から選んで登録 |
| `/jobs/[id]` | 企業詳細 | 選考状況の更新・求人情報・企業研究・AI分析・面接予定/応募履歴・メモ |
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
| `ANTHROPIC_API_KEY` | 任意 | サーバーのみ | **未設定が標準**（AI相談・キャリア分析・書類解析は「プロンプトをコピーして任意のAIに貼り付ける」方式）。設定するとアプリから Claude API を直接呼び出す方式に切り替わる。`NEXT_PUBLIC_` を付けないこと |

`service_role` / secret key はアプリでは使用しません。Vercel では Project Settings > Environment Variables に同じ値を設定します。

## Supabase のセットアップ

1. [Supabase](https://supabase.com) でプロジェクトを作成
2. **SQL Editor** で以下を順に実行（または Supabase CLI で `supabase db push`）
   - `supabase/migrations/20261223000000_initial_schema.sql`（テーブル・RLS）
   - `supabase/migrations/20261223000100_storage.sql`（非公開バケット `documents`）
   - `supabase/migrations/20261223000200_document_parsing.sql`（書類のテキスト抽出・AI解析の状態管理）
   - `supabase/migrations/20261223000300_agent_memory.sql`（AI相談の要約＝長期記憶の管理）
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

- 書類ごとの「AIで解析」ボタンで、書類テキストを含むプロンプトを作成します。任意のAIに貼り付け、回答（JSON）を貼り戻すと解析結果として保存します（下記「AIの使い方」参照）
- `ANTHROPIC_API_KEY` を設定している場合は、ボタンを押したときだけ Claude API を呼び出します（自動では送信しません）
- **送信前にメールアドレス・電話番号・郵便番号・URLを伏せ字に置き換えます**（AIに送る情報の最小化）
- 抽出結果（氏名・年齢・居住地・職歴/学歴・スキル/資格）は `documents.extracted_data` に保存するだけで、**プロフィールには自動反映しません**
- 「解析結果を確認」画面で項目ごとに反映するか選び、内容を修正してから反映します
  - 登録済みの基本情報は選んだ場合のみ上書き／同名のスキルは重複登録しない／登録済みと思われる職歴は初期状態で選択解除
- Claude API を使う場合の使用モデル：Claude Opus 5.6（`src/lib/ai/config.ts` の `AI_MODEL`）
  - このモデルは **30日間のデータ保持が必要** です（ゼロデータ保持の契約では使えません）
  - 安全上の理由でモデルが応答を拒否した場合に、別モデルで自動再試行する**サーバー側フォールバック**を有効にしています（`fallbacks: "default"`）
  - 応答が途中で切れた・形式に合わない場合は結果を保存せず、エラーとして表示します
- Claude API を使う場合の料金はAPIの従量課金です（解析1回ごとに発生）

## AI転職エージェント（Phase 3）

### AIの使い方（標準：任意のAIにプロンプトを貼り付ける）
アプリから AI のAPIは呼びません。AIチャット・キャリア分析・書類解析は、次の手順で行います。

1. アプリが、必要な参照情報を含むプロンプトを作成します（氏名は含めず、連絡先は伏せ字）
2. 「プロンプトをコピー」して、お使いのAI（ChatGPT・Gemini・Claude など）に貼り付けます
3. AIの回答をアプリに貼り付けて保存します

| 機能 | 貼り付ける回答 | 保存先 |
|---|---|---|
| AIチャット | 回答の全文。末尾の「【会話の要約】〜【会話の要約ここまで】」は長期記憶として会話に保存し、画面の回答からは除きます | `ai_messages`（`metadata.source = "external_ai"`）・`ai_conversations.summary` |
| キャリア分析 | AIが出力したJSON（```json で囲まれていても可）。プロンプトに JSON Schema を含め、貼り付け時に検証します | `ai_analysis`（`model = "external"`） |
| 書類解析 | 同上 | `documents.extracted_data`（その後、確認画面で選んだ項目だけプロフィールに反映） |

- プロンプトを作っただけでは何も保存しません。回答を保存した時点で、相談内容と回答をまとめて保存します
- JSON が形式に合わない場合は保存せず、問題のある項目名を表示します（AIに出力し直しを依頼してください）
- AIによっては Web 検索ができるため、プロンプトでは「Web検索を使った場合は出典（URL）を示す」よう指示しています
- `ANTHROPIC_API_KEY` を設定すると、同じ画面がアプリから Claude API を直接呼ぶ方式（ストリーミング表示・要約の自動作成）に切り替わります

### AIチャット
- 6つの相談モード（キャリア分析・求人分析・企業研究・書類作成・面接対策・転職相談）から選んで相談します。モードは会話ごとに固定されます
- 回答は Markdown（見出し・箇条書き・表）で整理して表示します（Claude API 方式ではストリーミング表示・生成の中止が可能）
- 会話とメッセージは `ai_conversations` / `ai_messages` に保存され、右側（スマホでは下部）の「相談履歴」から再開・削除できます
- プロンプトの作成（Claude API 方式では送信）は Ctrl / ⌘ + Enter（日本語入力の確定とぶつからないよう Enter 単独では実行しません）
- AIは外部への操作（応募・メール送信・日程確定・辞退・内定承諾・書類の最終確定）を行いません。提案と文案の作成にとどめるよう指示しています
- Claude API 方式では Web 検索は行いません（企業情報の取得は Phase 4 の予定）。最新相場などは「一般的な知識に基づく参考情報」と明記させています

### AIに渡す情報（必要なものだけ）
毎回すべての履歴を含めず、次の情報だけでプロンプトを組み立てます（`src/lib/agent/context.ts`。どちらの方式でも同じ）。

| 情報 | 内容 |
|---|---|
| プロフィール | 年齢・居住地・希望条件・職歴・学歴・スキル・資格（**氏名は送らない**、連絡先は伏せ字） |
| 前回のキャリア分析 | 要点（要約・強み・弱み・適性職種・次の行動）と、本人の評価・修正コメント |
| 過去の相談の要約 | 今回の相談内容と関連が高いもの最大3件＋直近2件（文字の2-gramによる簡易検索） |
| この会話 | 直近20件のメッセージ。それより前は会話の要約で補う |

### 長期記憶（会話の要約）
- プロンプト方式：毎回、回答の末尾に会話全体の要約（600文字以内）を付けるようAIに依頼し、貼り付けた回答から取り出して保存します。要約がない回答の場合は以前の要約を残します
- Claude API 方式：会話の最初の1往復の後と、その後メッセージが6件たまるごとに、AIが会話を要約して保存します（応答の送信後にバックグラウンドで実行）
- 以後の相談では全文ではなく要約を参照するため、以前の相談と矛盾しない提案をしつつ、送信量（料金）を抑えます
- 相談を削除すると、その要約（記憶）も削除されます

### キャリア分析
- 「キャリア分析を実行」で、職歴の分析・スキルの棚卸し・強み/弱み・市場価値の推定・適性職種・年収アップの方向性・キャリアロードマップ・次の行動を作成し、`ai_analysis` に保存します
- 市場価値は一般的な相場知識に基づく参考値です（最新の求人データは参照しません）
- 結果画面で5段階の評価と修正コメントを登録できます。コメントは次回の分析・相談でAIが参照します

### 料金について
- プロンプト方式：アプリ側でAIの料金は発生しません（お使いのAIサービスの料金・利用規約に従います）
- Claude API 方式：チャット1往復・要約更新・キャリア分析のそれぞれでAPI料金が発生します。指示文はプロンプトキャッシュの対象にし、各回答のトークン使用量は `ai_messages.metadata` に保存しています

## 求人・企業管理（Phase 4）

「応募先」（企業＋求人＋選考状況）を単位に管理します。

### 求人の登録
1. **求人URLから読み込む**：サーバーが公開ページを1回だけ取得します。
   - ページに求人データ（schema.org の JobPosting）があれば、AIを使わずに項目を自動入力
   - なければページの本文から、任意のAIで項目を読み取るためのプロンプトを作成
   - 取得できない場合（ログインが必要・自動取得の禁止・掲載終了・PDFなど）は、本文の貼り付けか手動入力に切り替え
2. 最後に必ず本人が内容を確認・修正して登録します。

URL取得の安全対策：http(s)・標準ポートのみ、社内・ローカルなど内部アドレスへの接続を拒否（名前解決の結果とリダイレクト先も毎回確認）、robots.txt で禁止されたページは取得しない、ログインが必要なページは取得しない、10秒・2MBで打ち切り、リダイレクトは3回まで。

### AI求人検索・企業研究
アプリ自体は求人サイトを検索・巡回しません。希望条件・経歴をもとに、**Web検索ができるAI**（検索機能をオンにした ChatGPT・Gemini・Claude など）に貼り付けるプロンプトを作り、AIの回答（JSON）を検証して取り込みます。検索結果は選んだものだけを「気になる求人」として登録し、http(s) 以外のURLは登録できません。ログインが必要なページや利用規約で禁止された方法で情報を集めないよう、プロンプトで指示しています。

### 求人分析
プロフィール・職歴・スキル・前回のキャリア分析と求人を比較し、適合度・スキル比較・年収/待遇・メリット/デメリット・応募優先度を保存します（`ai_analysis`）。適合度は一覧にも表示されます。

### 選考状況・面接予定・履歴
ステータス・優先度・回答期限・面接予定・メモを記録します。ステータスの変更などは応募履歴（`activity_logs`）に残ります。応募・企業への連絡・面接日程の確定・辞退・内定承諾はアプリからは行いません（本人が行います）。

## セキュリティ

- APIキー等はすべて環境変数で管理し、Git にコミットしない（`.env*` は `.gitignore` 済み、`.env.example` のみ管理）
- 認証：`src/proxy.ts` で全ページのセッションを確認し、未ログインは `/login` へ。さらにサーバー側（`src/lib/auth.ts`）で `getUser()` による検証と `ALLOWED_EMAILS` の照合を実施
- 認可：Supabase RLS により本人のデータのみアクセス可能。匿名ロールの権限は剥奪
- Storage：`documents` バケットは非公開。`{user_id}/` フォルダ単位でアクセス制御
- ログイン後の遷移先はアプリ内パスのみ許可（オープンリダイレクト対策）
- 入力値は zod で検証（Server Action ではクライアントの値を信用せず、サーバー側で再検証）
- アップロードファイルはサーバー側で形式（マジックナンバー）・サイズを検証。保存パスは本人フォルダかつUUID形式のみ許可
- 書類のダウンロードは本人確認後に60秒有効の署名付きURLを発行
- AIに送る書類テキスト・プロフィール・相談内容から連絡先情報を伏せ字化（保存される原文は変更しない）。氏名はAI相談・分析には送らない。参照情報内の指示文には従わないようAIに指示
- AIチャットのAPI（`/api/agent/chat`）は、ログイン確認に加え、JSON以外・別サイトからのリクエストを拒否（CSRF対策）。入力は4000文字まで、1つの会話は200メッセージまで
- AIの回答はHTMLとして描画しない（Markdownのみ）。リンクは別タブ・参照元を送らない設定で開く
- 他のユーザーの行を参照するデータ（例：他人の企業を指す応募先、他人の会話へのメッセージ）はデータベースのトリガーで拒否（外部キーの確認は RLS の対象外のため）
- 求人ページの取得は内部アドレス・ログイン必須ページ・robots.txt で禁止されたページを拒否（上記）
- 外部のURL（求人・企業サイト・出典）は http(s) のみ保存・リンク表示し、別タブ・参照元を送らない設定で開く
- 操作履歴（プロフィール更新・書類・応募先の登録/ステータス変更/面接予定/AI分析/削除）を `activity_logs` に記録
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
      agent/            AI転職エージェント（actions.ts、analyses/[id] = キャリア分析の結果）
      jobs/             求人・企業管理（[id] = 企業詳細）
      profile/          プロフィール・書類（actions.ts / document-actions.ts = Server Actions、
                        documents/[id]/review = 解析結果の確認、documents/[id]/download = ダウンロード）
    api/agent/chat/     AIチャットのAPI（ストリーミング）
    login/              ログイン画面・Server Actions
  components/
    ui/                 shadcn/ui コンポーネント
    layout/             サイドバー・ボトムナビ・ヘッダー
    common/             ページ見出し・サンプル表示・準備中ボタン
    agent/ jobs/ profile/  画面固有コンポーネント（agent = チャット・相談履歴・キャリア分析表示）
  lib/
    supabase/           Supabaseクライアント（ブラウザ／サーバー／proxy）
    auth.ts             認証確認（Data Access Layer）
    data/               DB読み書き（プロフィール取得・操作履歴）
    validation/         入力検証（zod）
    documents/          ファイル形式判定・テキスト抽出・解析結果の反映
    ai/                 AI共通（プロンプト出力・回答JSONの検証・Claude API設定・書類解析・伏せ字化）
    agent/              AI転職エージェント（チャット処理・参照情報の組み立て・要約・キャリア分析・関連検索）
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
- ログイン時、AI転職エージェントは実データ（保存した相談・分析）を表示。デモモードでは相談できない
- ログイン時、求人・企業管理は実データを表示。デモモードではサンプルを表示し、登録・AI分析はできない
- ホームは Phase 6 で実データに置き換える（現在はサンプル表示）
