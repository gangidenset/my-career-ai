"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getWritableContext } from "@/lib/action-context";
import { type ActionResult, toFieldErrors } from "@/lib/action-result";
import { AI_MODEL, createAnthropicClient } from "@/lib/ai/config";
import { describeApiError } from "@/lib/agent/ai-errors";
import { analyzeCareer, type StoredCareerAnalysis, careerAnalysisSchema } from "@/lib/agent/career-analysis";
import { ChatRequestError, chatRequestSchema } from "@/lib/agent/chat-context";
import { buildAgentContext } from "@/lib/agent/context";
import { buildExternalChatPrompt, externalAnswerSchema, saveExternalChatAnswer } from "@/lib/agent/external-chat";
import { buildCareerAnalysisPrompt } from "@/lib/agent/prompt-export";
import { MAX_PASTE_LENGTH, parsePastedJson } from "@/lib/ai/prompt-export";
import type { AppSupabaseClient } from "@/lib/auth";
import { logActivity } from "@/lib/data/activity";
import { listCareerAnalyses, listConversations } from "@/lib/data/agent";
import { getProfileBundle } from "@/lib/data/profile";
import { formDataToObject, idSchema } from "@/lib/validation/profile";
import type { Json } from "@/types/database";

const AGENT_PATH = "/agent";
/** 外部のAIで作成した結果に記録するモデル名 */
const EXTERNAL_MODEL_LABEL = "external";

/** 相談（会話）を削除する。メッセージも一緒に削除される */
export async function deleteConversation(id: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "IDが正しくありません" };

  const { data, error } = await ctx.supabase.from("ai_conversations").delete().eq("id", parsedId.data).select("id");
  if (error) return { ok: false, error: "削除に失敗しました" };
  if (!data?.length) return { ok: false, error: "相談が見つかりません" };

  await logActivity(ctx.supabase, { action: "agent.conversation_deleted", entityType: "ai_conversation", entityId: parsedId.data, summary: "AIとの相談を削除" });
  revalidatePath(AGENT_PATH);
  return { ok: true, message: "削除しました" };
}

/** キャリア分析に渡す情報（プロフィール・前回の分析と本人のコメント・最近の相談の要約） */
async function careerAnalysisContext(supabase: AppSupabaseClient): Promise<string | null> {
  const [bundle, analyses, conversations] = await Promise.all([
    getProfileBundle(supabase),
    listCareerAnalyses(supabase, 1),
    listConversations(supabase, 3),
  ]);
  if (bundle.careers.length === 0 && bundle.skills.length === 0) return null;

  const latest = analyses[0];
  return buildAgentContext({
    bundle,
    analysis: latest
      ? { createdAt: latest.createdAt, result: latest.analysis.result, userRating: latest.userRating, userFeedback: latest.userFeedback }
      : null,
    pastConversations: conversations
      .filter((c) => c.summary)
      .map((c) => ({ id: c.id, title: c.title, summary: c.summary!, updatedAt: c.updatedAt })),
    currentSummary: null,
  });
}

const NO_PROFILE = "先にプロフィールで職歴またはスキルを登録してください";

async function insertCareerAnalysis(
  supabase: AppSupabaseClient,
  stored: StoredCareerAnalysis,
): Promise<ActionResult<{ id: string }>> {
  const date = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium" }).format(new Date());
  const { data, error } = await supabase
    .from("ai_analysis")
    .insert({
      analysis_type: "career",
      title: `キャリア分析（${date}）`,
      summary: stored.result.summary,
      content: stored as unknown as Json,
      model: stored.model,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: "分析結果を保存できませんでした" };

  await logActivity(supabase, { action: "agent.career_analyzed", entityType: "ai_analysis", entityId: data.id, summary: "キャリア分析を保存" });
  revalidatePath(AGENT_PATH);
  return { ok: true, data: { id: data.id }, message: "キャリア分析を保存しました" };
}

/** キャリア分析を実行して保存する（Claude API を設定している場合） */
export async function runCareerAnalysis(): Promise<ActionResult<{ id: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const client = createAnthropicClient();
  if (!client) return { ok: false, error: "AI機能が未設定です（ANTHROPIC_API_KEY を設定してください）" };

  const context = await careerAnalysisContext(ctx.supabase);
  if (!context) return { ok: false, error: NO_PROFILE };

  try {
    return await insertCareerAnalysis(ctx.supabase, await analyzeCareer(client, context, AI_MODEL));
  } catch (error) {
    console.error("career analysis failed:", (error as Error)?.name);
    return { ok: false, error: describeApiError(error) };
  }
}

/** キャリア分析：任意のAIに貼り付けるプロンプトを作る */
export async function getCareerAnalysisPrompt(): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const context = await careerAnalysisContext(ctx.supabase);
  if (!context) return { ok: false, error: NO_PROFILE };
  return { ok: true, data: { prompt: buildCareerAnalysisPrompt(context) } };
}

/** キャリア分析：AIの回答（JSON）を検証して保存する */
export async function saveCareerAnalysisAnswer(text: string): Promise<ActionResult<{ id: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  if (typeof text !== "string" || !text.trim()) return { ok: false, error: "AIの回答を貼り付けてください" };
  if (text.length > MAX_PASTE_LENGTH) return { ok: false, error: `AIの回答は${MAX_PASTE_LENGTH}文字以内にしてください` };

  const parsed = parsePastedJson(careerAnalysisSchema, text);
  if (!parsed.ok) return parsed;
  return insertCareerAnalysis(ctx.supabase, { version: 1, model: EXTERNAL_MODEL_LABEL, result: parsed.data });
}

/** AIチャット：任意のAIに貼り付けるプロンプトを作る（この時点では保存しない） */
export async function getChatPrompt(input: unknown): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = chatRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "入力内容を確認してください" };
  try {
    return { ok: true, data: { prompt: await buildExternalChatPrompt(ctx.supabase, parsed.data) } };
  } catch (error) {
    if (error instanceof ChatRequestError) return { ok: false, error: error.message };
    console.error("chat prompt failed:", (error as Error)?.name);
    return { ok: false, error: "プロンプトを作成できませんでした" };
  }
}

/** AIチャット：相談内容と、貼り付けられたAIの回答を保存する */
export async function saveChatAnswer(input: unknown): Promise<ActionResult<{ conversationId: string; summarySaved: boolean }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = externalAnswerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "入力内容を確認してください" };
  try {
    const data = await saveExternalChatAnswer(ctx.supabase, parsed.data);
    revalidatePath(AGENT_PATH);
    return { ok: true, data, message: "回答を保存しました" };
  } catch (error) {
    if (error instanceof ChatRequestError) return { ok: false, error: error.message };
    console.error("chat save failed:", (error as Error)?.name);
    return { ok: false, error: "回答を保存できませんでした" };
  }
}

const feedbackSchema = z.object({
  id: idSchema,
  rating: z.preprocess(
    (v) => (v === "" || v === undefined ? null : Number(v)),
    z.number().int().min(1).max(5).nullable(),
  ),
  feedback: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : null),
    z.string().max(2000, { message: "コメントは2000文字以内で入力してください" }).nullable(),
  ),
});

/** 分析結果への本人の評価・修正コメント（次回以降の分析・相談でAIが参照する） */
export async function saveAnalysisFeedback(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = feedbackSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: "入力内容を確認してください", fieldErrors: toFieldErrors(parsed.error.issues) };

  const { data, error } = await ctx.supabase
    .from("ai_analysis")
    .update({ user_rating: parsed.data.rating, user_feedback: parsed.data.feedback })
    .eq("id", parsed.data.id)
    .select("id");
  if (error) return { ok: false, error: "保存に失敗しました" };
  if (!data?.length) return { ok: false, error: "分析結果が見つかりません" };

  await logActivity(ctx.supabase, { action: "agent.analysis_feedback", entityType: "ai_analysis", entityId: parsed.data.id, summary: "キャリア分析に評価・コメントを登録" });
  revalidatePath(AGENT_PATH);
  revalidatePath(`${AGENT_PATH}/analyses/${parsed.data.id}`);
  return { ok: true, message: "保存しました" };
}

export async function deleteAnalysis(id: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "IDが正しくありません" };

  const { data, error } = await ctx.supabase.from("ai_analysis").delete().eq("id", parsedId.data).select("id");
  if (error) return { ok: false, error: "削除に失敗しました" };
  if (!data?.length) return { ok: false, error: "分析結果が見つかりません" };

  await logActivity(ctx.supabase, { action: "agent.analysis_deleted", entityType: "ai_analysis", entityId: parsedId.data, summary: "キャリア分析を削除" });
  revalidatePath(AGENT_PATH);
  return { ok: true, message: "削除しました" };
}
