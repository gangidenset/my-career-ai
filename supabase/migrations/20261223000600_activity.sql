-- Phase 6：活動管理（タスク・スケジュール・活動レポート・AIによる次の行動提案）
-- tasks テーブル自体は初期スキーマで作成済み。入力の上限と、ホーム・レポート用の索引を追加する。

alter table public.tasks
  add constraint tasks_title_length check (char_length(btrim(title)) between 1 and 200),
  add constraint tasks_description_length check (description is null or char_length(description) <= 2000),
  add constraint tasks_completed_after_created check (completed_at is null or completed_at >= created_at - interval '1 minute');

-- 活動レポート・ホームの「最近の活動」は期間で絞り込む
create index if not exists activity_logs_user_created on public.activity_logs (user_id, created_at desc);
-- 次の行動提案（ai_analysis.analysis_type = 'suggestion'）の最新を取得する索引は初期スキーマの
-- (user_id, analysis_type, created_at desc) を使う
