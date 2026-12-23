import "server-only";

import { readStoredCareerAnalysis, type StoredCareerAnalysis } from "@/lib/agent/career-analysis";
import type { AppSupabaseClient } from "@/lib/auth";
import { DataAccessError } from "@/lib/data/profile";
import type { AiConversationRow, AiMessageRow } from "@/types/database";
import type { ChatMessage, Conversation, ConversationListItem } from "@/types/domain";

const CONVERSATION_COLUMNS = "id, mode, title, summary, summarized_message_count, updated_at";

function toListItem(row: Pick<AiConversationRow, "id" | "mode" | "title" | "summary" | "updated_at">): ConversationListItem {
  return { id: row.id, mode: row.mode, title: row.title, summary: row.summary, updatedAt: row.updated_at };
}

function toMessage(row: Pick<AiMessageRow, "id" | "role" | "content" | "created_at">): ChatMessage {
  return { id: row.id, role: row.role, content: row.content, createdAt: row.created_at };
}

/** 相談履歴の一覧（新しい順） */
export async function listConversations(supabase: AppSupabaseClient, limit = 50): Promise<ConversationListItem[]> {
  const { data, error } = await supabase
    .from("ai_conversations")
    .select(CONVERSATION_COLUMNS)
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw new DataAccessError("相談履歴を取得できませんでした");
  return (data ?? []).map(toListItem);
}

/** 会話とメッセージ（古い順）。見つからなければ null */
export async function getConversation(supabase: AppSupabaseClient, id: string): Promise<Conversation | null> {
  const [conv, msgs] = await Promise.all([
    supabase.from("ai_conversations").select(CONVERSATION_COLUMNS).eq("id", id).maybeSingle(),
    supabase
      .from("ai_messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true }),
  ]);
  if (conv.error || msgs.error) throw new DataAccessError("相談履歴を取得できませんでした");
  if (!conv.data) return null;
  return {
    ...toListItem(conv.data),
    summarizedMessageCount: conv.data.summarized_message_count,
    messages: (msgs.data ?? []).map(toMessage),
  };
}

export type CareerAnalysisRecord = {
  id: string;
  createdAt: string;
  title: string | null;
  summary: string | null;
  analysis: StoredCareerAnalysis;
  userRating: number | null;
  userFeedback: string | null;
};

const ANALYSIS_COLUMNS = "id, created_at, title, summary, content, user_rating, user_feedback";

type AnalysisRowSubset = {
  id: string;
  created_at: string;
  title: string | null;
  summary: string | null;
  content: unknown;
  user_rating: number | null;
  user_feedback: string | null;
};

function toAnalysis(row: AnalysisRowSubset): CareerAnalysisRecord | null {
  const analysis = readStoredCareerAnalysis(row.content);
  if (!analysis) return null;
  return {
    id: row.id,
    createdAt: row.created_at,
    title: row.title,
    summary: row.summary,
    analysis,
    userRating: row.user_rating,
    userFeedback: row.user_feedback,
  };
}

/** キャリア分析の履歴（新しい順） */
export async function listCareerAnalyses(supabase: AppSupabaseClient, limit = 20): Promise<CareerAnalysisRecord[]> {
  const { data, error } = await supabase
    .from("ai_analysis")
    .select(ANALYSIS_COLUMNS)
    .eq("analysis_type", "career")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new DataAccessError("分析結果を取得できませんでした");
  return (data ?? []).map(toAnalysis).filter((a): a is CareerAnalysisRecord => a !== null);
}

export async function getCareerAnalysis(supabase: AppSupabaseClient, id: string): Promise<CareerAnalysisRecord | null> {
  const { data, error } = await supabase
    .from("ai_analysis")
    .select(ANALYSIS_COLUMNS)
    .eq("analysis_type", "career")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new DataAccessError("分析結果を取得できませんでした");
  return data ? toAnalysis(data) : null;
}
