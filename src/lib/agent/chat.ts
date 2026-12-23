import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { describeApiError, describeStopReason } from "@/lib/agent/ai-errors";
import {
  buildChatInputs,
  type ChatRequest,
  createConversation,
  loadConversationForChat,
  makeTitle,
} from "@/lib/agent/chat-context";
import { needsSummaryUpdate, summarizeConversation } from "@/lib/agent/memory";
import { systemInstructions } from "@/lib/agent/prompts";
import { type ChatStreamEvent, encodeEvent } from "@/lib/agent/stream-protocol";
import type { AppSupabaseClient } from "@/lib/auth";
import { ChatRequestError } from "@/lib/agent/chat-context";
import { getConversation } from "@/lib/data/agent";
import type { Json } from "@/types/database";

export {
  AGENT_MODE_VALUES,
  ChatRequestError,
  chatRequestSchema,
  HISTORY_WINDOW,
  MAX_MESSAGE_LENGTH,
  MAX_MESSAGES_PER_CONVERSATION,
  type ChatRequest,
} from "@/lib/agent/chat-context";

export type ChatDeps = {
  supabase: AppSupabaseClient;
  client: Anthropic;
  model: string;
  /** 応答の送信後に実行する処理（本番は next/server の after） */
  schedule: (task: () => Promise<void>) => void;
  signal?: AbortSignal;
};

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
  const conv =
    (await loadConversationForChat(supabase, input.conversationId, 1)) ??
    (await createConversation(supabase, input.mode, input.message));

  // ---- 2. AIに渡す情報（必要なものだけ） ----
  // 保存前の会話内容から組み立てる（今回の相談は history の末尾に含まれる）
  const { context, history } = await buildChatInputs(supabase, conv, input.message);

  const { error: userMsgError } = await supabase
    .from("ai_messages")
    .insert({ conversation_id: conv.id, role: "user", content: input.message });
  if (userMsgError) throw new ChatRequestError("メッセージを保存できませんでした", 500);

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
