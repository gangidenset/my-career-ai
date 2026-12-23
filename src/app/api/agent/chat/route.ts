import { after, NextResponse } from "next/server";
import { AI_MODEL, createAnthropicClient } from "@/lib/ai/config";
import { ChatRequestError, chatRequestSchema, startChat } from "@/lib/agent/chat";
import { getAuthContext } from "@/lib/auth";
import { isTrustedJsonRequest } from "@/lib/request-guard";

// AIの回答生成（ストリーミング）と、その後の要約更新に時間がかかるため
export const maxDuration = 300;

const json = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/** AI転職エージェントとの相談（応答は1行1イベントのJSONでストリーミング） */
export async function POST(request: Request) {
  if (!isTrustedJsonRequest(request)) return json("不正なリクエストです", 403);

  const ctx = await getAuthContext();
  if (ctx.mode === "demo") return json("デモモードではAIと相談できません（Supabaseを設定してください）", 403);

  const client = createAnthropicClient();
  if (!client) return json("AI機能が未設定です（ANTHROPIC_API_KEY を設定してください）", 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json("不正なリクエストです", 400);
  }
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return json(parsed.error.issues[0]?.message ?? "入力内容を確認してください", 400);

  try {
    const stream = await startChat(parsed.data, {
      supabase: ctx.supabase,
      client,
      model: AI_MODEL,
      schedule: (task) => after(task),
      signal: request.signal,
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    if (error instanceof ChatRequestError) return json(error.message, error.status);
    console.error("agent chat setup failed:", (error as Error)?.name);
    return json("相談を開始できませんでした。時間をおいて再度お試しください", 500);
  }
}
