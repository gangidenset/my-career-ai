import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { describeApiError, describeStopReason } from "@/lib/agent/ai-errors";
import { buildAgentContext, buildMessageHistory, type PastConversation } from "@/lib/agent/context";
import { needsSummaryUpdate, summarizeConversation } from "@/lib/agent/memory";
import { systemInstructions } from "@/lib/agent/prompts";
import { selectRelevant } from "@/lib/agent/relevance";
import { type ChatStreamEvent, encodeEvent } from "@/lib/agent/stream-protocol";
import type { AppSupabaseClient } from "@/lib/auth";
import { logActivity } from "@/lib/data/activity";
import { getConversation, listCareerAnalyses, listConversations } from "@/lib/data/agent";
import { getProfileBundle } from "@/lib/data/profile";
import type { Json } from "@/types/database";

export const AGENT_MODE_VALUES = ["career", "job", "company", "document", "interview", "consult"] as const;
export const MAX_MESSAGE_LENGTH = 4000;
/** 1つの会話で保存するメッセージ数の上限（長すぎる会話は新しい会話に切り替えてもらう） */
export const MAX_MESSAGES_PER_CONVERSATION = 200;
/** APIに送る直近メッセージ数。それより前は会話の要約で補う */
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

export type ChatDeps = {
  supabase: AppSupabaseClient;
  client: Anthropic;
  model: string;
  /** 応答の送信後に実行する処理（本番は next/server の after） */
  schedule: (task: () => Promise<void>) => void;
  signal?: AbortSignal;
};

export class ChatRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function makeTitle(message: string): string {
  const oneLine = message.replace(/\s+/g, " ").trim();
  return oneLine.length > 40 ? `${oneLine.slice(0, 40)}…` : oneLine;
}

/**
 * AIチャットの1往復を処理し、応答をストリーミングで返す。
 * 1. 会話・本人のメッセージを保存
 * 2. プロフィール・前回の分析・関連する過去の相談の要約を取得（全履歴は送らない）
 * 3. Claude API の応答をストリーミングしながら転送
 * 4. 応答を保存し、応答送信後に会話の要約（長期記憶）を更新
 */
export async function startChat(input: ChatRequest, deps: ChatDeps): Promise<ReadableStream<Uint8Array>> {
  const { supabase } = deps;

  // ---- 1. 会話とメッセージの保存 ----
  let conversation = input.conversationId ? await getConversation(supabase, input.conversationId) : null;
  if (input.conversationId && !conversation) throw new ChatRequestError("相談が見つかりません", 404);
  if (conversation && conversation.messages.length >= MAX_MESSAGES_PER_CONVERSATION) {
    throw new ChatRequestError("この相談はメッセージ数の上限に達しました。新しい相談を始めてください", 400);
  }

  if (!conversation) {
    const { data, error } = await supabase
      .from("ai_conversations")
      .insert({ mode: input.mode, title: makeTitle(input.message) })
      .select("id")
      .single();
    if (error) throw new ChatRequestError("相談を保存できませんでした", 500);
    await logActivity(supabase, {
      action: "agent.conversation_started",
      entityType: "ai_conversation",
      entityId: data.id,
      summary: `AIに相談：${makeTitle(input.message)}`,
    });
    conversation = await getConversation(supabase, data.id);
    if (!conversation) throw new ChatRequestError("相談を保存できませんでした", 500);
  }
  const conv = conversation;

  const { error: userMsgError } = await supabase
    .from("ai_messages")
    .insert({ conversation_id: conv.id, role: "user", content: input.message });
  if (userMsgError) throw new ChatRequestError("メッセージを保存できませんでした", 500);

  // ---- 2. AIに渡す情報（必要なものだけ） ----
  const [bundle, analyses, conversations] = await Promise.all([
    getProfileBundle(supabase),
    listCareerAnalyses(supabase, 1),
    listConversations(supabase, 50),
  ]);
  const candidates: (PastConversation & { text: string })[] = conversations
    .filter((c) => c.id !== conv.id && c.summary)
    .map((c) => ({ id: c.id, title: c.title, summary: c.summary!, updatedAt: c.updatedAt, text: `${c.title ?? ""} ${c.summary}` }));
  const pastConversations = selectRelevant(input.message, candidates);

  const allMessages = [...conv.messages, { role: "user" as const, content: input.message }];
  const truncated = allMessages.length > HISTORY_WINDOW;
  const latest = analyses[0];
  const context = buildAgentContext({
    bundle,
    analysis: latest
      ? { createdAt: latest.createdAt, result: latest.analysis.result, userRating: latest.userRating, userFeedback: latest.userFeedback }
      : null,
    pastConversations,
    currentSummary: truncated ? conv.summary : null,
  });
  const history = buildMessageHistory(allMessages, HISTORY_WINDOW);

  // ---- 3. ストリーミング ----
  const encoder = new TextEncoder();
  const abort = new AbortController();
  deps.signal?.addEventListener("abort", () => abort.abort());

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatStreamEvent) => {
        try {
          controller.enqueue(encoder.encode(encodeEvent(event)));
        } catch {
          // 接続が切れている
        }
      };
      send({ type: "conversation", id: conv.id, title: conv.title ?? makeTitle(input.message) });

      try {
        const stream = deps.client.beta.messages.stream(
          {
            model: deps.model,
            max_tokens: 16000,
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            output_config: { effort: "medium" },
            system: [
              // 指示文は会話を通して変わらないため、キャッシュして料金を抑える
              { type: "text", text: systemInstructions(conv.mode), cache_control: { type: "ephemeral" } },
              { type: "text", text: context },
            ],
            messages: history,
          },
          { signal: abort.signal },
        );

        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            send({ type: "text", text: event.delta.text });
          }
        }
        const final = await stream.finalMessage();

        if (final.stop_reason === "refusal") {
          // 途中まで生成された回答は破棄する
          send({ type: "error", message: describeStopReason("refusal") });
          return;
        }

        let text = final.content
          .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
          .map((b) => b.text)
          .join("");
        if (final.stop_reason === "max_tokens") {
          const note = "\n\n（回答が長くなったため途中で終了しました。続きが必要な場合は「続けて」と送ってください）";
          text += note;
          send({ type: "text", text: note });
        }
        if (!text.trim()) {
          send({ type: "error", message: describeStopReason(final.stop_reason) });
          return;
        }

        const usage = final.usage;
        const metadata = {
          model: final.model,
          stop_reason: final.stop_reason,
          usage: {
            input_tokens: usage.input_tokens,
            output_tokens: usage.output_tokens,
            cache_read_input_tokens: usage.cache_read_input_tokens ?? 0,
            cache_creation_input_tokens: usage.cache_creation_input_tokens ?? 0,
          },
        } satisfies Json;

        const { data: saved, error } = await supabase
          .from("ai_messages")
          .insert({ conversation_id: conv.id, role: "assistant", content: text, metadata })
          .select("id")
          .single();
        if (error) {
          send({ type: "error", message: "回答を保存できませんでした" });
          return;
        }
        // 会話の更新日時を進める（一覧の並び順用。updated_at はトリガーで更新される）
        await supabase.from("ai_conversations").update({ mode: conv.mode }).eq("id", conv.id);
        send({ type: "done", messageId: saved.id });

        // ---- 4. 長期記憶（要約）の更新：応答の送信後に実行 ----
        deps.schedule(() => updateConversationSummary(supabase, deps.client, deps.model, conv.id));
      } catch (error) {
        if (!abort.signal.aborted) console.error("agent chat failed:", (error as Error)?.name);
        send({ type: "error", message: describeApiError(error) });
      } finally {
        try {
          controller.close();
        } catch {
          // すでに閉じている
        }
      }
    },
    cancel() {
      abort.abort();
    },
  });
}

/** 新しいメッセージが一定数たまっていれば、会話の要約を更新する（失敗しても会話には影響させない） */
export async function updateConversationSummary(
  supabase: AppSupabaseClient,
  client: Anthropic,
  model: string,
  conversationId: string,
): Promise<void> {
  try {
    const conv = await getConversation(supabase, conversationId);
    if (!conv) return;
    const count = conv.messages.length;
    const isFirstExchange = conv.summarizedMessageCount === 0 && count >= 2;
    if (!isFirstExchange && !needsSummaryUpdate(count, conv.summarizedMessageCount)) return;

    const summary = await summarizeConversation(
      client,
      model,
      conv.summary,
      conv.messages.slice(conv.summarizedMessageCount).map((m) => ({ role: m.role, content: m.content })),
    );
    await supabase
      .from("ai_conversations")
      .update({ summary, summarized_message_count: count })
      .eq("id", conversationId);
  } catch (error) {
    console.error("conversation summary failed:", (error as Error)?.name);
  }
}
