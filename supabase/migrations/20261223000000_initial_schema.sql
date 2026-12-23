-- =============================================================
-- My Career AI 初期スキーマ（仕様書 6章）
-- - 全テーブルに user_id（所有者）を持たせ、RLSで本人のみアクセス可能にする
-- - 将来の複数ユーザー対応を妨げない構造
-- - 基本的に created_at / updated_at を持つ（activity_logs は追記専用のため created_at のみ）
-- =============================================================

-- ---------- 共通：updated_at 自動更新 ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- 列挙型 ----------
create type public.application_status as enum (
  'interested',      -- 気になる求人
  'preparing',       -- 応募準備中
  'applied',         -- 応募済み
  'screening',       -- 書類選考中
  'interview_1',     -- 一次面接
  'interview_2',     -- 二次面接
  'interview_final', -- 最終面接
  'offered',         -- 内定
  'declined',        -- 辞退
  'rejected'         -- 不採用
);

create type public.ai_mode as enum (
  'career', 'job', 'company', 'document', 'interview', 'consult'
);

-- ---------- profiles：本人の基本情報・希望条件 ----------
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  full_name text,
  age smallint check (age between 0 and 150),
  location text,
  desired_job_types text[] not null default '{}',
  desired_locations text[] not null default '{}',
  desired_salary_min integer check (desired_salary_min >= 0), -- 万円
  desired_salary_max integer check (desired_salary_max >= 0), -- 万円
  job_change_reason text,
  priorities text[] not null default '{}', -- 転職で重視する条件（優先順）
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- career_histories：学歴・職歴・業務経験 ----------
create table public.career_histories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('work', 'education')),
  organization text not null,
  title text,
  start_date date,
  end_date date,
  is_current boolean not null default false,
  description text,
  achievements text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- skills：技術スキル・資格・習熟度 ----------
create table public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (category in ('skill', 'certification')),
  name text not null,
  level smallint check (level between 1 and 5),
  years_of_experience numeric(4, 1) check (years_of_experience >= 0),
  acquired_on date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- documents：履歴書・職務経歴書・関連資料 ----------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('resume', 'cv', 'other')),
  title text not null,
  storage_path text not null, -- Storage 'documents' バケット内のパス（{user_id}/...）
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  extraction_status text not null default 'pending'
    check (extraction_status in ('pending', 'processing', 'done', 'failed')),
  extracted_text text,
  extracted_data jsonb, -- AIが抽出した内容（ユーザー確認前）
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- companies：企業情報 ----------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  website_url text,
  industry text,
  headquarters text,
  employee_count text,
  overview text,
  culture text,
  source_urls text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- job_postings：求人情報 ----------
create table public.job_postings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company_id uuid references public.companies (id) on delete set null,
  title text not null,
  url text,
  source text, -- 出典
  location text,
  employment_type text,
  remote_policy text,
  salary_min integer check (salary_min >= 0), -- 万円
  salary_max integer check (salary_max >= 0), -- 万円
  description text,
  required_skills text[] not null default '{}',
  preferred_skills text[] not null default '{}',
  fetched_at timestamptz, -- 情報取得日時
  raw_data jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- applications：企業ごとの応募・選考状況 ----------
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  job_posting_id uuid references public.job_postings (id) on delete set null,
  status public.application_status not null default 'interested',
  priority smallint check (priority between 1 and 5),
  match_score smallint check (match_score between 0 and 100),
  applied_at timestamptz,
  response_deadline timestamptz, -- 回答期限
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- interviews：面接日時・質問・回答・振り返り ----------
create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  application_id uuid not null references public.applications (id) on delete cascade,
  stage text not null check (stage in ('casual', 'first', 'second', 'final', 'other')),
  scheduled_at timestamptz,
  format text check (format in ('online', 'onsite', 'phone')),
  location_or_url text,
  questions jsonb not null default '[]',
  answers jsonb not null default '[]',
  reflection text, -- 面接後の振り返り
  result text check (result in ('pending', 'passed', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- ai_conversations：AIとの会話履歴 ----------
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode public.ai_mode not null default 'consult',
  title text,
  application_id uuid references public.applications (id) on delete set null,
  summary text, -- 長期記憶用の要約（Phase 3）
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 会話内の各メッセージ（必要なメッセージだけを検索・抽出してAIに渡すため分割して保存）
create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- ai_analysis：キャリア分析・求人分析・企業研究結果 ----------
create table public.ai_analysis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  analysis_type text not null
    check (analysis_type in ('career', 'job_posting', 'company', 'matching', 'interview', 'suggestion')),
  company_id uuid references public.companies (id) on delete cascade,
  job_posting_id uuid references public.job_postings (id) on delete cascade,
  application_id uuid references public.applications (id) on delete cascade,
  conversation_id uuid references public.ai_conversations (id) on delete set null,
  title text,
  summary text,
  content jsonb not null default '{}',
  score smallint check (score between 0 and 100),
  model text,
  user_rating smallint check (user_rating between 1 and 5), -- ユーザーによる評価
  user_feedback text,                                       -- ユーザーによる修正・コメント
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- tasks：転職活動のタスク ----------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  application_id uuid references public.applications (id) on delete set null,
  title text not null,
  description text,
  due_date date,
  priority smallint check (priority between 1 and 3),
  source text not null default 'user' check (source in ('user', 'ai')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- activity_logs：操作履歴（追記専用） ----------
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action text not null,       -- 例: application.created, document.uploaded
  entity_type text,
  entity_id uuid,
  summary text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

-- ---------- document_versions：書類の変更履歴 ----------
create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id uuid references public.documents (id) on delete cascade,
  application_id uuid references public.applications (id) on delete set null,
  doc_type text not null
    check (doc_type in ('resume', 'cv', 'self_pr', 'motivation', 'interview_answer', 'other')),
  version integer not null default 1 check (version >= 1),
  content text not null,
  change_note text,
  created_by text not null default 'user' check (created_by in ('user', 'ai')),
  is_final boolean not null default false, -- 最終確定（本人の承認が必要）
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- インデックス ----------
create index on public.career_histories (user_id, sort_order);
create index on public.skills (user_id);
create index on public.documents (user_id, created_at desc);
create index on public.companies (user_id);
create index on public.job_postings (user_id);
create index on public.job_postings (company_id);
create index on public.applications (user_id, status);
create index on public.applications (company_id);
create index on public.applications (job_posting_id);
create index on public.interviews (user_id, scheduled_at);
create index on public.interviews (application_id);
create index on public.ai_conversations (user_id, updated_at desc);
create index on public.ai_conversations (application_id);
create index on public.ai_messages (conversation_id, created_at);
create index on public.ai_messages (user_id);
create index on public.ai_analysis (user_id, analysis_type, created_at desc);
create index on public.ai_analysis (company_id);
create index on public.ai_analysis (job_posting_id);
create index on public.ai_analysis (application_id);
create index on public.ai_analysis (conversation_id);
create index on public.tasks (user_id, completed_at, due_date);
create index on public.tasks (application_id);
create index on public.activity_logs (user_id, created_at desc);
create index on public.document_versions (user_id, doc_type, created_at desc);
create index on public.document_versions (document_id);
create index on public.document_versions (application_id);

-- ---------- updated_at トリガー & RLS ----------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'career_histories', 'skills', 'documents', 'companies',
    'job_postings', 'applications', 'interviews', 'ai_conversations',
    'ai_messages', 'ai_analysis', 'tasks', 'document_versions'
  ]
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;

  foreach t in array array[
    'profiles', 'career_histories', 'skills', 'documents', 'companies',
    'job_postings', 'applications', 'interviews', 'ai_conversations',
    'ai_messages', 'ai_analysis', 'tasks', 'activity_logs', 'document_versions'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "owner_select" on public.%I for select to authenticated
         using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "owner_insert" on public.%I for insert to authenticated
         with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "owner_delete" on public.%I for delete to authenticated
         using ((select auth.uid()) = user_id)', t);
    -- activity_logs は追記専用（更新不可）
    if t <> 'activity_logs' then
      execute format(
        'create policy "owner_update" on public.%I for update to authenticated
           using ((select auth.uid()) = user_id)
           with check ((select auth.uid()) = user_id)', t);
    end if;
  end loop;
end;
$$;

-- 匿名ユーザーには一切のアクセスを許可しない
revoke all on all tables in schema public from anon;
