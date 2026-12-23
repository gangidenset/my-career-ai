"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getWritableContext } from "@/lib/action-context";
import { type ActionResult, toFieldErrors } from "@/lib/action-result";
import { MAX_PASTE_LENGTH, parsePastedJson } from "@/lib/ai/prompt-export";
import { buildAgentContext, formatProfileContext } from "@/lib/agent/context";
import type { AppSupabaseClient } from "@/lib/auth";
import { getStatusMeta } from "@/lib/constants/application-status";
import { logActivity } from "@/lib/data/activity";
import { listCareerAnalyses } from "@/lib/data/agent";
import { getApplicationDetail, interviewStageLabel, listApplications } from "@/lib/data/jobs";
import { getProfileBundle } from "@/lib/data/profile";
import {
  companyResearchSchema,
  jobAnalysisSchema,
  jobSearchResultSchema,
  type PostingExtraction,
  postingExtractionSchema,
  type StoredCompanyResearch,
  type StoredJobAnalysis,
} from "@/lib/jobs/ai-schemas";
import { fetchPublicPage, PageFetchError } from "@/lib/jobs/fetch-page";
import { extractJobPostingJsonLd, extractTitle, htmlToText, type ParsedPosting } from "@/lib/jobs/html-extract";
import {
  buildCompanyResearchPrompt,
  buildJobAnalysisPrompt,
  buildJobSearchPrompt,
  buildPostingExtractionPrompt,
  formatPostingContext,
} from "@/lib/jobs/prompts";
import { createApplicationRecords, deleteApplicationRecords, isAppliedStage, JobServiceError } from "@/lib/jobs/service";
import {
  createApplicationSchema,
  httpUrl,
  interviewScheduleSchema,
  isHttpUrl,
  type JobSearchConditions,
  jobSearchConditionsSchema,
  localDateTimeToIso,
  memoSchema,
  updatePostingSchema,
  updateStatusSchema,
} from "@/lib/validation/jobs";
import { formDataToObject, idSchema } from "@/lib/validation/profile";
import type { Json } from "@/types/database";

/** 外部のAIで作成した結果に記録するモデル名 */
const EXTERNAL_MODEL_LABEL = "external";
const INVALID = "入力内容を確認してください";

function revalidateJobs(id?: string) {
  revalidatePath("/jobs");
  revalidatePath("/");
  if (id) revalidatePath(`/jobs/${id}`);
}

function failure(error: unknown, fallback: string): ActionResult<never> {
  if (error instanceof JobServiceError) return { ok: false, error: error.message };
  console.error(fallback, (error as Error)?.name);
  return { ok: false, error: fallback };
}

function checkPaste(text: unknown): string | null {
  if (typeof text !== "string" || !text.trim()) return "AIの回答を貼り付けてください";
  if (text.length > MAX_PASTE_LENGTH) return `AIの回答は${MAX_PASTE_LENGTH}文字以内にしてください`;
  return null;
}

// ---------------------------------------------------------------- 登録・編集・削除

/** 応募先（企業・求人・選考状況）を登録する */
export async function createApplication(_prev: ActionResult, formData: FormData): Promise<ActionResult<{ id: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = createApplicationSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: INVALID, fieldErrors: toFieldErrors(parsed.error.issues) };
  try {
    const id = await createApplicationRecords(ctx.supabase, parsed.data);
    revalidateJobs();
    return { ok: true, data: { id }, message: "登録しました" };
  } catch (error) {
    return failure(error, "登録に失敗しました");
  }
}

/** 企業・求人情報を編集する */
export async function updatePosting(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = updatePostingSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: INVALID, fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;

  const { data: app } = await ctx.supabase.from("applications").select("id, company_id, job_posting_id").eq("id", v.id).maybeSingle();
  if (!app) return { ok: false, error: "応募先が見つかりません" };

  const { error: companyError } = await ctx.supabase
    .from("companies")
    .update({ name: v.companyName, industry: v.industry, website_url: v.websiteUrl })
    .eq("id", app.company_id);
  if (companyError) return { ok: false, error: "保存に失敗しました" };

  const posting = {
    title: v.title,
    url: v.url,
    source: v.source,
    location: v.location,
    employment_type: v.employmentType,
    remote_policy: v.remotePolicy,
    salary_min: v.salaryMin,
    salary_max: v.salaryMax,
    description: v.description,
    required_skills: v.requiredSkills,
    preferred_skills: v.preferredSkills,
  };
  if (app.job_posting_id) {
    const { error } = await ctx.supabase.from("job_postings").update(posting).eq("id", app.job_posting_id);
    if (error) return { ok: false, error: "保存に失敗しました" };
  } else {
    const { data, error } = await ctx.supabase
      .from("job_postings")
      .insert({ ...posting, company_id: app.company_id })
      .select("id")
      .single();
    if (error) return { ok: false, error: "保存に失敗しました" };
    await ctx.supabase.from("applications").update({ job_posting_id: data.id }).eq("id", app.id);
  }

  await logActivity(ctx.supabase, { action: "application.posting_updated", entityType: "application", entityId: app.id, summary: "求人情報を更新" });
  revalidateJobs(app.id);
  return { ok: true, message: "保存しました" };
}

/** 選考状況（ステータス・優先度・回答期限）を更新する。ステータスの変更は履歴に残す */
export async function updateApplicationStatus(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = updateStatusSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: INVALID, fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;

  const { data: current } = await ctx.supabase
    .from("applications")
    .select("id, status, applied_at, response_deadline")
    .eq("id", v.id)
    .maybeSingle();
  if (!current) return { ok: false, error: "応募先が見つかりません" };

  const deadline = localDateTimeToIso(v.responseDeadline);
  const { error } = await ctx.supabase
    .from("applications")
    .update({
      status: v.status,
      priority: v.priority,
      response_deadline: deadline,
      applied_at: current.applied_at ?? (isAppliedStage(v.status) ? new Date().toISOString() : null),
    })
    .eq("id", v.id);
  if (error) return { ok: false, error: "保存に失敗しました" };

  if (current.status !== v.status) {
    await logActivity(ctx.supabase, {
      action: "application.status_changed",
      entityType: "application",
      entityId: v.id,
      summary: `選考ステータス：${getStatusMeta(current.status).label} → ${getStatusMeta(v.status).label}`,
      metadata: { from: current.status, to: v.status },
    });
  }
  if ((current.response_deadline ?? null) !== deadline && deadline) {
    await logActivity(ctx.supabase, { action: "application.deadline_set", entityType: "application", entityId: v.id, summary: "回答期限を設定" });
  }
  revalidateJobs(v.id);
  return { ok: true, message: "保存しました" };
}

export async function saveApplicationMemo(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = memoSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: INVALID, fieldErrors: toFieldErrors(parsed.error.issues) };
  const { data, error } = await ctx.supabase
    .from("applications")
    .update({ memo: parsed.data.memo.trim() || null })
    .eq("id", parsed.data.id)
    .select("id");
  if (error) return { ok: false, error: "保存に失敗しました" };
  if (!data?.length) return { ok: false, error: "応募先が見つかりません" };
  revalidateJobs(parsed.data.id);
  return { ok: true, message: "メモを保存しました" };
}

export async function deleteApplication(id: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "IDが正しくありません" };
  try {
    const name = await deleteApplicationRecords(ctx.supabase, parsedId.data);
    if (name === null) return { ok: false, error: "応募先が見つかりません" };
    await logActivity(ctx.supabase, { action: "application.deleted", entityType: "application", entityId: parsedId.data, summary: `${name}を削除` });
    revalidateJobs();
    return { ok: true, message: "削除しました" };
  } catch (error) {
    return failure(error, "削除に失敗しました");
  }
}

// ---------------------------------------------------------------- 面接予定

export async function addInterview(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = interviewScheduleSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: INVALID, fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const { error } = await ctx.supabase.from("interviews").insert({
    application_id: v.applicationId,
    stage: v.stage,
    scheduled_at: localDateTimeToIso(v.scheduledAt),
    format: v.format,
    location_or_url: v.locationOrUrl,
    result: "pending",
  });
  // 他人の応募先を指定した場合は所有者チェック（トリガー）で拒否される
  if (error) return { ok: false, error: "面接予定を保存できませんでした" };
  await logActivity(ctx.supabase, {
    action: "interview.scheduled",
    entityType: "application",
    entityId: v.applicationId,
    summary: `${interviewStageLabel(v.stage)}の予定を登録`,
  });
  revalidateJobs(v.applicationId);
  return { ok: true, message: "面接予定を登録しました" };
}

export async function deleteInterview(id: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "IDが正しくありません" };
  const { data, error } = await ctx.supabase.from("interviews").delete().eq("id", parsedId.data).select("application_id, stage");
  if (error) return { ok: false, error: "削除に失敗しました" };
  if (!data?.length) return { ok: false, error: "面接予定が見つかりません" };
  await logActivity(ctx.supabase, {
    action: "interview.deleted",
    entityType: "application",
    entityId: data[0].application_id,
    summary: `${interviewStageLabel(data[0].stage)}の予定を削除`,
  });
  revalidateJobs(data[0].application_id);
  return { ok: true, message: "削除しました" };
}

// ---------------------------------------------------------------- URLから登録

export type FetchedPosting = {
  url: string;
  fetchedAt: string;
  pageTitle: string | null;
  /** ページに埋め込まれた求人データ（schema.org JobPosting）。あればAIなしで項目を埋められる */
  structured: ParsedPosting | null;
  /** AIに渡す本文（短すぎる場合は null） */
  pageText: string | null;
};

/** 求人ページ（公開ページ）を取得する。保存はしない */
export async function fetchJobPage(url: string): Promise<ActionResult<FetchedPosting>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsedUrl = httpUrl.safeParse(url);
  if (!parsedUrl.success) return { ok: false, error: parsedUrl.error.issues[0].message };
  try {
    const page = await fetchPublicPage(parsedUrl.data);
    const text = htmlToText(page.html);
    return {
      ok: true,
      data: {
        url: page.url,
        fetchedAt: page.fetchedAt,
        pageTitle: extractTitle(page.html),
        structured: extractJobPostingJsonLd(page.html),
        // ログインページなど本文がほとんどない場合は使わない
        pageText: text.length >= 200 ? text : null,
      },
    };
  } catch (error) {
    if (error instanceof PageFetchError) return { ok: false, error: error.message };
    console.error("job page fetch failed:", (error as Error)?.name);
    return { ok: false, error: "ページを取得できませんでした" };
  }
}

const postingPromptSchema = z
  .object({
    url: z.preprocess((v) => (v === "" ? null : v), httpUrl.nullable()),
    pageText: z.preprocess((v) => (typeof v === "string" && v.trim() ? v : null), z.string().max(60000).nullable()),
  })
  .refine((v) => v.url || v.pageText, { message: "URLまたは求人の本文を入力してください" });

/** 求人票の解析：任意のAIに貼り付けるプロンプト */
export async function getPostingPrompt(input: { url: string | null; pageText: string | null }): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = postingPromptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  return { ok: true, data: { prompt: buildPostingExtractionPrompt(parsed.data) } };
}

/** 求人票の解析：AIの回答（JSON）を検証して返す（保存はせず、登録フォームに入れる） */
export async function parsePostingAnswer(text: string): Promise<ActionResult<PostingExtraction>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const invalid = checkPaste(text);
  if (invalid) return { ok: false, error: invalid };
  const parsed = parsePastedJson(postingExtractionSchema, text);
  return parsed.ok ? { ok: true, data: parsed.data } : parsed;
}

// ---------------------------------------------------------------- AI求人検索

export async function getJobSearchPrompt(input: unknown): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = jobSearchConditionsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  const [bundle, apps] = await Promise.all([getProfileBundle(ctx.supabase), listApplications(ctx.supabase)]);
  const prompt = buildJobSearchPrompt({
    conditions: parsed.data as JobSearchConditions,
    profileContext: `<profile>\n${formatProfileContext(bundle)}\n</profile>`,
    registeredCompanies: [...new Set(apps.map((a) => a.company.name))].slice(0, 50),
    now: new Date(),
  });
  return { ok: true, data: { prompt } };
}

export type SearchResultItem = z.infer<typeof jobSearchResultSchema>["results"][number] & { urlValid: boolean };

/** AI求人検索：AIの回答（JSON）を検証して一覧にする（保存はしない） */
export async function parseJobSearchAnswer(text: string): Promise<ActionResult<{ results: SearchResultItem[]; note: string | null }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const invalid = checkPaste(text);
  if (invalid) return { ok: false, error: invalid };
  const parsed = parsePastedJson(jobSearchResultSchema, text);
  if (!parsed.ok) return parsed;
  const results = parsed.data.results.slice(0, 10).map((r) => ({ ...r, urlValid: isHttpUrl(r.url) }));
  return { ok: true, data: { results, note: parsed.data.note } };
}

const registerResultSchema = z.object({
  companyName: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(200),
  location: z.string().trim().max(200).nullable(),
  salaryMin: z.number().int().min(0).max(100000).nullable(),
  salaryMax: z.number().int().min(0).max(100000).nullable(),
  url: httpUrl,
  source: z.string().trim().max(200),
  fetchedAt: z.string().max(64),
  fitScore: z.number().int().min(0).max(100),
  reason: z.string().max(2000),
});

/** AI求人検索：選んだ求人を「気になる求人」として登録する */
export async function registerSearchResults(items: unknown): Promise<ActionResult<{ count: number }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = z.array(registerResultSchema).min(1, { message: "登録する求人を選んでください" }).max(10).safeParse(items);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };

  let count = 0;
  try {
    for (const r of parsed.data) {
      const fetchedAt = Number.isNaN(Date.parse(r.fetchedAt)) ? null : new Date(r.fetchedAt).toISOString();
      const [min, max] = r.salaryMin !== null && r.salaryMax !== null && r.salaryMin > r.salaryMax ? [r.salaryMax, r.salaryMin] : [r.salaryMin, r.salaryMax];
      await createApplicationRecords(
        ctx.supabase,
        {
          companyName: r.companyName,
          industry: null,
          websiteUrl: null,
          title: r.title,
          url: r.url,
          source: `AI求人検索（${r.source || new URL(r.url).hostname}）`,
          location: r.location,
          employmentType: null,
          remotePolicy: null,
          salaryMin: min,
          salaryMax: max,
          requiredSkills: [],
          preferredSkills: [],
          description: null,
          status: "interested",
          priority: null,
          matchScore: r.fitScore,
          fetchedAt,
        },
        { memo: `AIの推薦理由：${r.reason}`, logSummary: `${r.companyName}をAI求人検索から登録` },
      );
      count++;
    }
  } catch (error) {
    revalidateJobs();
    const result = failure(error, "登録に失敗しました");
    return count > 0 && !result.ok ? { ok: false, error: `${count}件登録しましたが、残りの登録に失敗しました` } : result;
  }
  revalidateJobs();
  return { ok: true, data: { count }, message: `${count}件を「気になる求人」に登録しました` };
}

// ---------------------------------------------------------------- 求人分析・企業研究

async function profileContextWithAnalysis(supabase: AppSupabaseClient): Promise<string> {
  const [bundle, analyses] = await Promise.all([getProfileBundle(supabase), listCareerAnalyses(supabase, 1)]);
  const latest = analyses[0];
  return buildAgentContext({
    bundle,
    analysis: latest
      ? { createdAt: latest.createdAt, result: latest.analysis.result, userRating: latest.userRating, userFeedback: latest.userFeedback }
      : null,
    pastConversations: [],
    currentSummary: null,
  });
}

/** 求人分析（経歴とのマッチング）のプロンプト */
export async function getJobAnalysisPrompt(applicationId: string): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const id = idSchema.safeParse(applicationId);
  if (!id.success) return { ok: false, error: "IDが正しくありません" };
  const [app, profileContext] = await Promise.all([getApplicationDetail(ctx.supabase, id.data), profileContextWithAnalysis(ctx.supabase)]);
  if (!app) return { ok: false, error: "応募先が見つかりません" };
  if (!app.posting) return { ok: false, error: "先に求人情報を登録してください" };
  return { ok: true, data: { prompt: buildJobAnalysisPrompt({ profileContext, posting: formatPostingContext(app) }) } };
}

/** 求人分析の結果（JSON）を保存し、適合度を応募先に反映する */
export async function saveJobAnalysisAnswer(applicationId: string, text: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const id = idSchema.safeParse(applicationId);
  if (!id.success) return { ok: false, error: "IDが正しくありません" };
  const invalid = checkPaste(text);
  if (invalid) return { ok: false, error: invalid };
  const parsed = parsePastedJson(jobAnalysisSchema, text);
  if (!parsed.ok) return parsed;

  const { data: app } = await ctx.supabase.from("applications").select("id, company_id, job_posting_id").eq("id", id.data).maybeSingle();
  if (!app) return { ok: false, error: "応募先が見つかりません" };
  const stored: StoredJobAnalysis = { version: 1, model: EXTERNAL_MODEL_LABEL, result: parsed.data };
  const { error } = await ctx.supabase.from("ai_analysis").insert({
    analysis_type: "job_posting",
    application_id: app.id,
    job_posting_id: app.job_posting_id,
    company_id: app.company_id,
    title: "求人分析",
    summary: parsed.data.summary,
    content: stored as unknown as Json,
    score: parsed.data.matchScore,
    model: EXTERNAL_MODEL_LABEL,
  });
  if (error) return { ok: false, error: "分析結果を保存できませんでした" };
  await ctx.supabase.from("applications").update({ match_score: parsed.data.matchScore }).eq("id", app.id);
  await logActivity(ctx.supabase, {
    action: "application.analyzed",
    entityType: "application",
    entityId: app.id,
    summary: `求人分析を保存（適合度${parsed.data.matchScore}）`,
  });
  revalidateJobs(app.id);
  return { ok: true, message: "求人分析を保存しました" };
}

/** 企業研究のプロンプト */
export async function getCompanyResearchPrompt(applicationId: string): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const id = idSchema.safeParse(applicationId);
  if (!id.success) return { ok: false, error: "IDが正しくありません" };
  const app = await getApplicationDetail(ctx.supabase, id.data);
  if (!app) return { ok: false, error: "応募先が見つかりません" };
  return { ok: true, data: { prompt: buildCompanyResearchPrompt({ posting: formatPostingContext(app), now: new Date() }) } };
}

/** 企業研究の結果（JSON）を保存し、企業概要・業界・参照URLを企業情報に反映する */
export async function saveCompanyResearchAnswer(applicationId: string, text: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const id = idSchema.safeParse(applicationId);
  if (!id.success) return { ok: false, error: "IDが正しくありません" };
  const invalid = checkPaste(text);
  if (invalid) return { ok: false, error: invalid };
  const parsed = parsePastedJson(companyResearchSchema, text);
  if (!parsed.ok) return parsed;

  const { data: app } = await ctx.supabase.from("applications").select("id, company_id").eq("id", id.data).maybeSingle();
  if (!app) return { ok: false, error: "応募先が見つかりません" };
  const { data: company } = await ctx.supabase.from("companies").select("industry").eq("id", app.company_id).single();

  // http(s) 以外のURLは保存しない（画面にリンクとして表示するため）
  const result = { ...parsed.data, sources: parsed.data.sources.filter((s) => isHttpUrl(s.url)).slice(0, 30) };
  const stored: StoredCompanyResearch = { version: 1, model: EXTERNAL_MODEL_LABEL, result };
  const { error } = await ctx.supabase.from("ai_analysis").insert({
    analysis_type: "company",
    company_id: app.company_id,
    application_id: app.id,
    title: "企業研究",
    summary: result.overview.slice(0, 500),
    content: stored as unknown as Json,
    model: EXTERNAL_MODEL_LABEL,
  });
  if (error) return { ok: false, error: "企業研究を保存できませんでした" };
  await ctx.supabase
    .from("companies")
    .update({
      overview: result.overview.slice(0, 4000),
      culture: result.culture.slice(0, 4000),
      source_urls: result.sources.map((s) => s.url),
      ...(company?.industry ? {} : result.industry ? { industry: result.industry.slice(0, 100) } : {}),
    })
    .eq("id", app.company_id);
  await logActivity(ctx.supabase, { action: "company.researched", entityType: "application", entityId: app.id, summary: "企業研究を保存" });
  revalidateJobs(app.id);
  return { ok: true, message: "企業研究を保存しました" };
}
