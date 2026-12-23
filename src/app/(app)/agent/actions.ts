"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getWritableContext } from "@/lib/action-context";
import { type ActionResult, toFieldErrors } from "@/lib/action-result";
import { AI_MODEL, createAnthropicClient } from "@/lib/ai/config";
import { describeApiError } from "@/lib/agent/ai-errors";
import { analyzeCareer } from "@/lib/agent/career-analysis";
import { buildAgentContext } from "@/lib/agent/context";
import { logActivity } from "@/lib/data/activity";
import { listCareerAnalyses, listConversations } from "@/lib/data/agent";
import { getProfileBundle } from "@/lib/data/profile";
import { formDataToObject, idSchema } from "@/lib/validation/profile";
import type { Json } from "@/types/database";

const AGENT_PATH = "/agent";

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

/** キャリア分析を実行して保存する */
export async function runCareerAnalysis(): Promise<ActionResult<{ id: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const client = createAnthropicClient();
  if (!client) return { ok: false, error: "AI機能が未設定です（ANTHROPIC_API_KEY を設定してください）" };

  const [bundle, analyses, conversations] = await Promise.all([
    getProfileBundle(ctx.supabase),
    listCareerAnalyses(ctx.supabase, 1),
    listConversations(ctx.supabase, 3),
  ]);
  if (bundle.careers.length === 0 && bundle.skills.length === 0) {
    return { ok: false, error: "先にプロフィールで職歴またはスキルを登録してください" };
  }

  const latest = analyses[0];
  const context = buildAgentContext({
    bundle,
    analysis: latest
      ? { createdAt: latest.createdAt, result: latest.analysis.result, userRating: latest.userRating, userFeedback: latest.userFeedback }
      : null,
    pastConversations: conversations
      .filter((c) => c.summary)
      .map((c) => ({ id: c.id, title: c.title, summary: c.summary!, updatedAt: c.updatedAt })),
    currentSummary: null,
  });

  try {
    const stored = await analyzeCareer(client, context, AI_MODEL);
    const date = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium" }).format(new Date());
    const { data, error } = await ctx.supabase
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

    await logActivity(ctx.supabase, { action: "agent.career_analyzed", entityType: "ai_analysis", entityId: data.id, summary: "キャリア分析を実行" });
    revalidatePath(AGENT_PATH);
    return { ok: true, data: { id: data.id }, message: "キャリア分析が完了しました" };
  } catch (error) {
    console.error("career analysis failed:", (error as Error)?.name);
    return { ok: false, error: describeApiError(error) };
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
