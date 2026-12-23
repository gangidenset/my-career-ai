-- =============================================================
-- Phase 3：AI転職エージェント（会話履歴・長期記憶・分析結果）
-- =============================================================

-- 会話の要約（長期記憶）に含めたメッセージ数。新しいメッセージが一定数たまったら要約を更新する。
alter table public.ai_conversations
  add column summarized_message_count integer not null default 0
    check (summarized_message_count >= 0);

-- メッセージ本文の上限（入力検証の最終防衛線）
alter table public.ai_messages
  add constraint ai_messages_content_length check (char_length(content) <= 100000);

-- キャリア分析などの一覧表示用
create index if not exists ai_analysis_conversation_lookup
  on public.ai_analysis (user_id, created_at desc);
