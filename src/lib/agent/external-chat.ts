import "server-only";

import { z } from "zod";
import {
  buildChatInputs,
  ChatRequestError,
  chatRequestSchema,
  createConversation,
  loadConversationForChat,
} from "@/lib/agent/chat-context";
import { buildChatPrompt, extractSummaryBlock } from "@/lib/agent/prompt-export";
import { MAX_PASTE_LENGTH } from "@/lib/ai/prompt-export";
import type { AppSupabaseClient } from "@/lib/auth";
import type { Json } from "@/types/database";

/**
 * 任意のAIにプロンプトを貼り付けて相談する場合の処理（アプリからAI APIは呼ばない）。
 * 1. buildExternalChatPrompt：参照情報を含むプロンプトを作る（この時点では何も保存しない）
 * 2. saveExternalChatAnswer：本人が貼り付けたAIの回答を、相談内容とあわせて保存する。
 *    回答の末尾の「会話の要約」は長期記憶として会話に保存する
 */

export const externalAnswerSchema = chatRequestSchema.extend({
  answer: z
    .string()
    .trim()
    .min(1, { message: "AIの回答を貼り付けてください" })
    .max(MAX_PASTE_LENGTH, { message: `AIの回答は${MAX_PASTE_LENGTH}文字以内にしてください` }),
});
export type ExternalAnswerInput = z.infer<typeof externalAnswerSchema>;

export async function buildExternalChatPrompt(
  supabase: AppSupabaseClient,
  input: z.infer<typeof chatRequestSchema>,
): Promise<string> {
  const conversation = await loadConversationForChat(supabase, input.conversationId);
  const mode = conversation?.mode ?? input.mode;
  const { context, history } = await buildChatInputs(supabase, conversation, input.message);
  return buildChatPrompt({ mode, context, history: history.slice(0, -1), message: history.at(-1)!.content });
}

export async function saveExternalChatAnswer(
  supabase: AppSupabaseClient,
  input: ExternalAnswerInput,
): Promise<{ conversationId: string; summarySaved: boolean }> {
  const existing = await loadConversationForChat(supabase, input.conversationId);
  const { answer, summary } = extractSummaryBlock(input.answer);
  const conv = existing ?? (await createConversation(supabase, input.mode, input.message));

  const metadata = { source: "external_ai" } satisfies Json;
  const { error } = await supabase.from("ai_messages").insert([
    { conversation_id: conv.id, role: "user", content: input.message },
    { conversation_id: conv.id, role: "assistant", content: answer, metadata },
  ]);
  if (error) {
    // 新しく作った会話は残さない
    if (!existing) await supabase.from("ai_conversations").delete().eq("id", conv.id);
    throw new ChatRequestError("回答を保存できませんでした", 500);
  }

  // 要約（長期記憶）と更新日時。要約がない回答なら以前の要約を残す
  const update = summary
    ? { summary, summarized_message_count: conv.messages.length + 2 }
    : { mode: conv.mode };
  await supabase.from("ai_conversations").update(update).eq("id", conv.id);
  return { conversationId: conv.id, summarySaved: Boolean(summary) };
}
