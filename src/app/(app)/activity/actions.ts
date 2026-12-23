"use server";

import { revalidatePath } from "next/cache";
import { getWritableContext } from "@/lib/action-context";
import { type ActionResult, toFieldErrors } from "@/lib/action-result";
import { readStoredSuggestions, type StoredSuggestions, suggestionsAnswerSchema } from "@/lib/activity/ai-schemas";
import { addDays, tokyoDate } from "@/lib/activity/dates";
import { buildSuggestionPrompt, formatReadiness, formatScheduleContext, formatTasksContext } from "@/lib/activity/prompts";
import { buildSchedule } from "@/lib/activity/schedule";
import { MAX_PASTE_LENGTH, parsePastedJson } from "@/lib/ai/prompt-export";
import type { AppSupabaseClient } from "@/lib/auth";
import { logActivity } from "@/lib/data/activity";
import { getActivityOverview } from "@/lib/data/activity-overview";
import { listCareerAnalyses } from "@/lib/data/agent";
import { getProfileBundle } from "@/lib/data/profile";
import { listDrafts } from "@/lib/data/writing";
import { formatApplicationsContext, formatInterviewNotes } from "@/lib/jobs/prompts";
import { formDataToObject, idSchema } from "@/lib/validation/profile";
import { taskInputSchema, taskToggleSchema, taskUpdateSchema } from "@/lib/validation/tasks";
import type { Json } from "@/types/database";

const INVALID = "入力内容を確認してください";
const EXTERNAL_MODEL_LABEL = "external";

function revalidateActivity(applicationId?: string | null) {
  revalidatePath("/");
  revalidatePath("/activity", "layout");
  if (applicationId) revalidatePath(`/jobs/${applicationId}`);
}

const clip = (text: string, max = 40) => (text.length > max ? `${text.slice(0, max)}…` : text);
/** 見出し行（## …）を除く */
const withoutHeading = (text: string) => text.replace(/^## .*\n/, "");

/** タスクを追加 */
export async function createTask(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = taskInputSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: INVALID, fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const { data, error } = await ctx.supabase
    .from("tasks")
    .insert({ title: v.title, description: v.description, due_date: v.dueDate, priority: v.priority, application_id: v.applicationId, source: "user" })
    .select("id")
    .single();
  // 他人の応募先を指定した場合は所有者チェック（トリガー）で拒否される
  if (error) return { ok: false, error: "タスクを保存できませんでした" };
  await logActivity(ctx.supabase, { action: "task.created", entityType: "task", entityId: data.id, summary: `タスクを追加：${clip(v.title)}` });
  revalidateActivity(v.applicationId);
  return { ok: true, message: "タスクを追加しました" };
}

/** タスクを編集 */
export async function updateTask(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = taskUpdateSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: INVALID, fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const { data, error } = await ctx.supabase
    .from("tasks")
    .update({ title: v.title, description: v.description, due_date: v.dueDate, priority: v.priority, application_id: v.applicationId })
    .eq("id", v.id)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "タスクを保存できませんでした" };
  revalidateActivity(v.applicationId);
  return { ok: true, message: "タスクを保存しました" };
}

/** 完了・未完了の切り替え */
export async function setTaskDone(input: unknown): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = taskToggleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: INVALID };
  const { id, done } = parsed.data;
  const { data, error } = await ctx.supabase
    .from("tasks")
    .update({ completed_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id, title, application_id");
  if (error || !data?.length) return { ok: false, error: "タスクを更新できませんでした" };
  if (done) {
    await logActivity(ctx.supabase, { action: "task.completed", entityType: "task", entityId: id, summary: `タスクを完了：${clip(data[0].title)}` });
  }
  revalidateActivity(data[0].application_id);
  return { ok: true, message: done ? "完了にしました" : "未完了に戻しました" };
}

export async function deleteTask(id: unknown): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: INVALID };
  const { data, error } = await ctx.supabase.from("tasks").delete().eq("id", parsed.data).select("application_id");
  if (error || !data?.length) return { ok: false, error: "タスクを削除できませんでした" };
  revalidateActivity(data[0].application_id);
  return { ok: true, message: "タスクを削除しました" };
}

/** 準備状況（件数・有無のみ。中身は送らない） */
async function readiness(supabase: AppSupabaseClient) {
  const [bundle, analyses, drafts] = await Promise.all([getProfileBundle(supabase), listCareerAnalyses(supabase, 1), listDrafts(supabase)]);
  const p = bundle.profile;
  return formatReadiness({
    profileFilled: Boolean(p.age || p.location || p.jobChangeReason),
    desiredConditions: p.desiredJobTypes.length > 0 || p.desiredLocations.length > 0 || p.desiredSalaryMin !== null,
    careers: bundle.careers.length,
    skills: bundle.skills.length,
    documents: bundle.documents.length,
    careerAnalysisDate: analyses[0] ? tokyoDate(analyses[0].createdAt) : null,
    drafts: drafts.length,
    finalizedDrafts: drafts.filter((d) => d.finalVersion !== null).length,
  });
}

/** AIによる次の行動提案：任意のAIに貼り付けるプロンプト（保存はしない） */
export async function getSuggestionPrompt(): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const overview = await getActivityOverview(ctx.supabase, { recentLimit: 30 });
  const { today, applications, tasks, interviews } = overview;
  const schedule = buildSchedule({ applications, interviews, tasks, today, days: 30 });
  const since = addDays(today, -14);
  const recentActivity = overview.recent
    .filter((l) => tokyoDate(l.createdAt) >= since)
    .map((l) => `- ${tokyoDate(l.createdAt)} ${l.companyName ? `${l.companyName}：` : ""}${l.summary}`)
    .join("\n");
  const { data: notes } = await ctx.supabase
    .from("ai_analysis")
    .select("application_id, title, summary, created_at")
    .eq("analysis_type", "interview")
    .neq("title", "想定質問")
    .order("created_at", { ascending: false })
    .limit(5);
  const companyOf = new Map(applications.map((a) => [a.id, a.company.name]));
  const prompt = buildSuggestionPrompt({
    today,
    applications: withoutHeading(formatApplicationsContext(applications)),
    tasks: formatTasksContext(tasks, today),
    schedule: formatScheduleContext(schedule, today),
    recentActivity,
    readiness: await readiness(ctx.supabase),
    interviewNotes: withoutHeading(
      formatInterviewNotes(
        (notes ?? []).map((n) => ({
          companyName: (n.application_id && companyOf.get(n.application_id)) || "応募先",
          title: n.title ?? "面接対策",
          summary: n.summary ?? "",
          createdAt: n.created_at,
        })),
      ),
    ),
  });
  return { ok: true, data: { prompt } };
}

/** AIの提案を保存（会社名から応募先を対応づける） */
export async function saveSuggestionAnswer(text: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  if (typeof text !== "string" || !text.trim()) return { ok: false, error: "AIの回答を貼り付けてください" };
  if (text.length > MAX_PASTE_LENGTH) return { ok: false, error: `AIの回答は${MAX_PASTE_LENGTH}文字以内にしてください` };
  const parsed = parsePastedJson(suggestionsAnswerSchema, text);
  if (!parsed.ok) return parsed;

  const [apps, companies] = await Promise.all([
    ctx.supabase.from("applications").select("id, company_id"),
    ctx.supabase.from("companies").select("id, name"),
  ]);
  const nameOf = new Map((companies.data ?? []).map((c) => [c.id, c.name]));
  const findApp = (name: string | null) => {
    if (!name) return null;
    const matches = (apps.data ?? []).filter((a) => nameOf.get(a.company_id) === name.trim());
    return matches.length === 1 ? matches[0].id : null;
  };
  const stored: StoredSuggestions = {
    version: 1,
    model: EXTERNAL_MODEL_LABEL,
    basedOn: tokyoDate(new Date()),
    items: parsed.data.suggestions.map((s) => ({ ...s, applicationId: findApp(s.relatedCompany) })),
  };
  const { error } = await ctx.supabase.from("ai_analysis").insert({
    analysis_type: "suggestion",
    title: "次の行動提案",
    summary: stored.items.map((s) => s.title).join(" / ").slice(0, 500),
    content: stored as unknown as Json,
    model: EXTERNAL_MODEL_LABEL,
  });
  if (error) return { ok: false, error: "提案を保存できませんでした" };
  await logActivity(ctx.supabase, { action: "suggestion.generated", summary: `AIによる次の行動提案を保存（${stored.items.length}件）` });
  revalidateActivity();
  return { ok: true, message: "提案を保存しました" };
}

const PRIORITY_TO_TASK = { high: 1, medium: 2, low: 3 } as const;

/** 提案をタスクに追加（本人の操作で。内容はクライアントからではなく、保存済みの提案から取る） */
export async function addSuggestionAsTask(suggestionId: unknown): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const [analysisId, indexText] = typeof suggestionId === "string" ? suggestionId.split(":") : [];
  const index = Number(indexText);
  if (!idSchema.safeParse(analysisId).success || !Number.isInteger(index) || index < 0) return { ok: false, error: INVALID };
  const { data } = await ctx.supabase.from("ai_analysis").select("content").eq("id", analysisId).eq("analysis_type", "suggestion").maybeSingle();
  const item = data ? readStoredSuggestions(data.content)?.items[index] : undefined;
  if (!item) return { ok: false, error: "提案が見つかりません" };

  // 提案後に応募先が削除されていれば、応募先なしで追加する
  let applicationId = item.applicationId;
  if (applicationId) {
    const { data: app } = await ctx.supabase.from("applications").select("id").eq("id", applicationId).maybeSingle();
    if (!app) applicationId = null;
  }
  const title = item.title.trim().slice(0, 200);
  const { data: existing } = await ctx.supabase.from("tasks").select("id").eq("title", title).is("completed_at", null).limit(1);
  if (existing?.length) return { ok: false, error: "同じタスクが既にあります" };
  const { data: task, error } = await ctx.supabase
    .from("tasks")
    .insert({
      title,
      description: item.reason.slice(0, 2000) || null,
      due_date: item.dueDate,
      priority: PRIORITY_TO_TASK[item.priority],
      application_id: applicationId,
      source: "ai",
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: "タスクに追加できませんでした" };
  await logActivity(ctx.supabase, { action: "task.created", entityType: "task", entityId: task.id, summary: `AIの提案をタスクに追加：${clip(title)}` });
  revalidateActivity(applicationId);
  return { ok: true, message: "タスクに追加しました" };
}
