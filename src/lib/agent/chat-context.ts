import "server-only";

import { z } from "zod";
import { buildAgentContext, buildMessageHistory, type HistoryMessage, type PastConversation } from "@/lib/agent/context";
import { selectRelevant } from "@/lib/agent/relevance";
import type { AppSupabaseClient } from "@/lib/auth";
import { logActivity } from "@/lib/data/activity";
import { getConversation, listCareerAnalyses, listConversations } from "@/lib/data/agent";
import { listApplications } from "@/lib/data/jobs";
import { getProfileBundle } from "@/lib/data/profile";
import { tokyoDate } from "@/lib/activity/dates";
import { formatTasksContext } from "@/lib/activity/prompts";
import { listTasks } from "@/lib/data/activity-overview";
import { formatApplicationsContext, formatInterviewNotes } from "@/lib/jobs/prompts";
import type { Task } from "@/types/domain";

/** AIチャットに渡す未完了タスク（最大30件） */
function tasksSection(tasks: Task[]): string {
  const body = formatTasksContext(tasks, tokyoDate(new Date()));
  return body ? `## 未完了のタスク\n${body}` : "";
}
import type { Conversation } from "@/types/domain";

/**
 * AIチャットの共通処理（Claude API を直接呼ぶ場合と、プロンプトを任意のAIに貼り付ける場合の両方で使う）
 */

export const AGENT_MODE_VALUES = ["career", "job", "company", "document", "interview", "consult"] as const;
export const MAX_MESSAGE_LENGTH = 4000;
/** 1つの会話で保存するメッセージ数の上限（長すぎる会話は新しい会話に切り替えてもらう） */
export const MAX_MESSAGES_PER_CONVERSATION = 200;
/** AIに渡す直近メッセージ数。それより前は会話の要約で補う */
export const HISTORY_WINDOW = 20;

export const chatRequestSchema = z.object({
  conversationId: z.uuid().nullable(),
  mode: z.enum(AGENT_MODE_VALUES),
  message: z
    .string()
    .trim()
    .min(1, { message: "相談内容を入力してください" })
    .max(MAX_MESSAGE_LENGTH, { message: `相談内容は${MAX_MESSAGE_LENGTH}文字以内で入力してください` }),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export class ChatRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function makeTitle(message: string): string {
  const oneLine = message.replace(/\s+/g, " ").trim();
  return oneLine.length > 40 ? `${oneLine.slice(0, 40)}…` : oneLine;
}

/** 続きの相談なら会話を取得（見つからない・上限到達ならエラー）。新しい相談なら null */
export async function loadConversationForChat(
  supabase: AppSupabaseClient,
  conversationId: string | null,
  adding = 2,
): Promise<Conversation | null> {
  if (!conversationId) return null;
  const conversation = await getConversation(supabase, conversationId);
  if (!conversation) throw new ChatRequestError("相談が見つかりません", 404);
  if (conversation.messages.length + adding > MAX_MESSAGES_PER_CONVERSATION) {
    throw new ChatRequestError("この相談はメッセージ数の上限に達しました。新しい相談を始めてください", 400);
  }
  return conversation;
}

/** 新しい会話を作成する */
export async function createConversation(
  supabase: AppSupabaseClient,
  mode: ChatRequest["mode"],
  message: string,
): Promise<Conversation> {
  const { data, error } = await supabase
    .from("ai_conversations")
    .insert({ mode, title: makeTitle(message) })
    .select("id")
    .single();
  if (error) throw new ChatRequestError("相談を保存できませんでした", 500);
  await logActivity(supabase, {
    action: "agent.conversation_started",
    entityType: "ai_conversation",
    entityId: data.id,
    summary: `AIに相談：${makeTitle(message)}`,
  });
  const conversation = await getConversation(supabase, data.id);
  if (!conversation) throw new ChatRequestError("相談を保存できませんでした", 500);
  return conversation;
}

/**
 * AIに渡す情報（必要なものだけ）を組み立てる。
 * プロフィール・応募先の一覧・前回の分析と本人のコメント・関連する過去の相談の要約・この会話の直近メッセージ。
 * history には今回の相談（message）も末尾に含まれる。
 */
export async function buildChatInputs(
  supabase: AppSupabaseClient,
  conversation: Conversation | null,
  message: string,
): Promise<{ context: string; history: HistoryMessage[] }> {
  const [bundle, analyses, conversations, applications, interviewNotes] = await Promise.all([
    getProfileBundle(supabase),
    listCareerAnalyses(supabase, 1),
    listConversations(supabase, 50),
    listApplications(supabase),
    supabase
      .from("ai_analysis")
      .select("application_id, title, summary, created_at")
      .eq("analysis_type", "interview")
      .neq("title", "想定質問")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  const companyOf = new Map(applications.map((a) => [a.id, a.company.name]));
  const tasks = await listTasks(supabase, applications).catch(() => []);
  const notes = (interviewNotes.data ?? []).map((n) => ({
    companyName: (n.application_id && companyOf.get(n.application_id)) || "応募先",
    title: n.title ?? "面接対策",
    summary: n.summary ?? "",
    createdAt: n.created_at,
  }));
  const candidates: (PastConversation & { text: string })[] = conversations
    .filter((c) => c.id !== conversation?.id && c.summary)
    .map((c) => ({ id: c.id, title: c.title, summary: c.summary!, updatedAt: c.updatedAt, text: `${c.title ?? ""} ${c.summary}` }));
  const pastConversations = selectRelevant(message, candidates);

  const allMessages = [...(conversation?.messages ?? []), { role: "user" as const, content: message }];
  const truncated = allMessages.length > HISTORY_WINDOW;
  const latest = analyses[0];
  const context = buildAgentContext({
    bundle,
    analysis: latest
      ? { createdAt: latest.createdAt, result: latest.analysis.result, userRating: latest.userRating, userFeedback: latest.userFeedback }
      : null,
    pastConversations,
    currentSummary: truncated ? (conversation?.summary ?? null) : null,
    jobs: [formatApplicationsContext(applications), formatInterviewNotes(notes), tasksSection(tasks)].filter(Boolean).join("\n\n"),
  });
  return { context, history: buildMessageHistory(allMessages, HISTORY_WINDOW) };
}
