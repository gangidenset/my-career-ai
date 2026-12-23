-- =============================================================
-- Phase 2：書類解析の状態管理
-- - extraction_*：ファイルからのテキスト抽出（PDF / Word）
-- - ai_parse_*：AIによる構造化（プロフィール候補の抽出）
-- =============================================================

alter table public.documents
  add column extraction_error text,
  add column ai_parse_status text not null default 'none'
    check (ai_parse_status in ('none', 'processing', 'done', 'failed')),
  add column ai_parse_error text,
  add column ai_parsed_at timestamptz,
  add column applied_at timestamptz; -- 抽出結果をプロフィールに反映した日時

-- 同じ所有者内でストレージパスは一意
create unique index documents_storage_path_key on public.documents (storage_path);
