"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getWritableContext } from "@/lib/action-context";
import type { ActionResult } from "@/lib/action-result";
import { MAX_PASTE_LENGTH, parsePastedJson } from "@/lib/ai/prompt-export";
import { profileContextWithAnalysis } from "@/lib/agent/profile-context";
import type { AppSupabaseClient } from "@/lib/auth";
import { logActivity } from "@/lib/data/activity";
import { getInterview, type InterviewRecord, listInterviewAnalyses, listInterviews } from "@/lib/data/interviews";
import { interviewStageLabel } from "@/lib/data/jobs";
import {
  mockEvaluationSchema,
  questionsAnswerSchema,
  reflectionAnswerSchema,
  type StoredInterviewAnalysis,
} from "@/lib/interviews/ai-schemas";
import { buildMockEvaluationPrompt, buildQuestionsPrompt, buildReflectionPrompt } from "@/lib/interviews/prompts";
import { loadApplicationContext } from "@/lib/jobs/application-context";
import {
  INTERVIEW_LIMITS,
  INTERVIEW_RESULTS,
  interviewRecordSchema,
  mockAnswersSchema,
  myAnswerSchema,
  type PrepQuestion,
} from "@/lib/validation/interviews";
import { idSchema } from "@/lib/validation/profile";
import type { Json } from "@/types/database";

const EXTERNAL_MODEL_LABEL = "external";
const INVALID = "入力内容を確認してください";

function revalidateInterview(i: Pick<InterviewRecord, "id" | "applicationId">) {
  revalidatePath(`/jobs/${i.applicationId}`);
  revalidatePath(`/jobs/${i.applicationId}/interviews/${i.id}`);
  revalidatePath("/");
}

function checkPaste(text: unknown): string | null {
  if (typeof text !== "string" || !text.trim()) return "AIの回答を貼り付けてください";
  if (text.length > MAX_PASTE_LENGTH) return `AIの回答は${MAX_PASTE_LENGTH}文字以内にしてください`;
  return null;
}

type Loaded = { supabase: AppSupabaseClient; interview: InterviewRecord };

/** ログイン確認・ID検証・面接の読み込み（本人の面接でなければ見つからない） */
async function load(interviewId: unknown): Promise<ActionResult<Loaded>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const id = idSchema.safeParse(interviewId);
  if (!id.success) return { ok: false, error: "IDが正しくありません" };
  const interview = await getInterview(ctx.supabase, id.data);
  if (!interview) return { ok: false, error: "面接が見つかりません" };
  return { ok: true, data: { supabase: ctx.supabase, interview } };
}

async function baseContext(supabase: AppSupabaseClient, interview: InterviewRecord) {
  const [app, profileContext] = await Promise.all([loadApplicationContext(supabase, interview.applicationId), profileContextWithAnalysis(supabase)]);
  if (!app) return null;
  return { app, profileContext, stageLabel: interviewStageLabel(interview.stage) };
}

async function saveAnalysis(supabase: AppSupabaseClient, interview: InterviewRecord, stored: StoredInterviewAnalysis, title: string, summary: string, score: number | null) {
  const { data: app } = await supabase.from("applications").select("company_id, job_posting_id").eq("id", interview.applicationId).single();
  const { error } = await supabase.from("ai_analysis").insert({
    analysis_type: "interview",
    application_id: interview.applicationId,
    company_id: app?.company_id ?? null,
    job_posting_id: app?.job_posting_id ?? null,
    title,
    summary: summary.slice(0, 500),
    content: stored as unknown as Json,
    score,
    model: EXTERNAL_MODEL_LABEL,
  });
  return !error;
}

async function log(supabase: AppSupabaseClient, interview: InterviewRecord, action: string, summary: string) {
  await logActivity(supabase, {
    action,
    entityType: "application",
    entityId: interview.applicationId,
    summary: `${interviewStageLabel(interview.stage)}：${summary}`,
    metadata: { interviewId: interview.id },
  });
}

// ---------------------------------------------------------------- 想定質問

/** 過去の面接の質問・振り返り（同じ応募先の他の面接）。質問の重複を避け、指摘を活かすため */
async function interviewHistory(supabase: AppSupabaseClient, interview: InterviewRecord): Promise<string | null> {
  const [interviews, analyses] = await Promise.all([listInterviews(supabase, interview.applicationId), listInterviewAnalyses(supabase, interview.applicationId)]);
  const lines: string[] = [];
  for (const i of interviews.filter((x) => x.id !== interview.id)) {
    if (i.asked.length === 0 && !i.reflection) continue;
    lines.push(`## ${interviewStageLabel(i.stage)}（結果：${INTERVIEW_RESULTS.find((r) => r.value === i.result)?.label ?? "未記録"}）`);
    if (i.asked.length) lines.push(`聞かれた質問：${i.asked.map((a) => a.question).join(" / ")}`);
    if (i.reflection) lines.push(`本人の振り返り：${i.reflection.slice(0, 1000)}`);
  }
  for (const a of analyses) {
    if (a.stored.kind === "reflection") lines.push(`振り返りでの改善点：${a.stored.result.improvements.join(" / ")}`);
    if (a.stored.kind === "mock") lines.push(`模擬面接で次に取り組むこと：${a.stored.result.nextFocus.join(" / ")}`);
  }
  return lines.length ? lines.slice(0, 40).join("\n") : null;
}

export async function getQuestionsPrompt(interviewId: string): Promise<ActionResult<{ prompt: string }>> {
  const loaded = await load(interviewId);
  if (!loaded.ok) return loaded;
  const { supabase, interview } = loaded.data!;
  const [base, history] = await Promise.all([baseContext(supabase, interview), interviewHistory(supabase, interview)]);
  if (!base) return { ok: false, error: "応募先が見つかりません" };
  return {
    ok: true,
    data: { prompt: buildQuestionsPrompt({ stageLabel: base.stageLabel, profileContext: base.profileContext, posting: base.app.posting, research: base.app.research, history }) },
  };
}

/** 想定質問を保存（同じ質問への自分の回答は引き継ぐ）。作成した質問は面接対策の履歴にも残す */
export async function saveQuestionsAnswer(interviewId: string, text: string): Promise<ActionResult> {
  const loaded = await load(interviewId);
  if (!loaded.ok) return loaded;
  const { supabase, interview } = loaded.data!;
  const invalid = checkPaste(text);
  if (invalid) return { ok: false, error: invalid };
  const parsed = parsePastedJson(questionsAnswerSchema, text);
  if (!parsed.ok) return parsed;
  if (parsed.data.questions.length === 0) return { ok: false, error: "質問が含まれていません" };

  const previous = new Map(interview.prep.map((q) => [q.question, q.myAnswer]));
  const cut = (v: string, max = 4000) => v.trim().slice(0, max);
  const questions: PrepQuestion[] = parsed.data.questions
    .filter((q) => q.question.trim())
    .slice(0, INTERVIEW_LIMITS.questions)
    .map((q) => ({
      id: randomUUID(),
      category: cut(q.category, 100),
      question: cut(q.question, 1000),
      intent: cut(q.intent),
      answerExample: cut(q.answerExample),
      tips: cut(q.tips),
      myAnswer: previous.get(cut(q.question, 1000)) ?? "",
    }));

  const { error } = await supabase.from("interviews").update({ questions: questions as unknown as Json }).eq("id", interview.id);
  if (error) return { ok: false, error: "想定質問を保存できませんでした" };
  await saveAnalysis(
    supabase,
    interview,
    { version: 1, kind: "questions", model: EXTERNAL_MODEL_LABEL, interviewId: interview.id, result: parsed.data },
    "想定質問",
    `${questions.length}問の想定質問と回答例`,
    null,
  );
  await log(supabase, interview, "interview.questions_generated", `想定質問を作成（${questions.length}問）`);
  revalidateInterview(interview);
  return { ok: true, message: `${questions.length}問の想定質問を保存しました` };
}

/** 想定質問への自分の回答を保存 */
export async function saveMyAnswer(input: unknown): Promise<ActionResult> {
  const parsed = myAnswerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  const loaded = await load(parsed.data.interviewId);
  if (!loaded.ok) return loaded;
  const { supabase, interview } = loaded.data!;
  if (!interview.prep.some((q) => q.id === parsed.data.questionId)) return { ok: false, error: "質問が見つかりません" };
  const questions = interview.prep.map((q) => (q.id === parsed.data.questionId ? { ...q, myAnswer: parsed.data.myAnswer } : q));
  const { error } = await supabase.from("interviews").update({ questions: questions as unknown as Json }).eq("id", interview.id);
  if (error) return { ok: false, error: "保存に失敗しました" };
  revalidateInterview(interview);
  return { ok: true, message: "回答を保存しました" };
}

// ---------------------------------------------------------------- 模擬面接

export async function getMockEvaluationPrompt(input: unknown): Promise<ActionResult<{ prompt: string }>> {
  const parsed = mockAnswersSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  const loaded = await load(parsed.data.interviewId);
  if (!loaded.ok) return loaded;
  const { supabase, interview } = loaded.data!;
  const base = await baseContext(supabase, interview);
  if (!base) return { ok: false, error: "応募先が見つかりません" };
  const answers = parsed.data.answers.filter((a) => a.answer);
  return {
    ok: true,
    data: { prompt: buildMockEvaluationPrompt({ stageLabel: base.stageLabel, profileContext: base.profileContext, posting: base.app.posting, answers }) },
  };
}

export async function saveMockEvaluation(input: unknown, text: string): Promise<ActionResult> {
  const parsed = mockAnswersSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  const loaded = await load(parsed.data.interviewId);
  if (!loaded.ok) return loaded;
  const { supabase, interview } = loaded.data!;
  const invalid = checkPaste(text);
  if (invalid) return { ok: false, error: invalid };
  const evaluation = parsePastedJson(mockEvaluationSchema, text);
  if (!evaluation.ok) return evaluation;
  const answers = parsed.data.answers.filter((a) => a.answer);
  const saved = await saveAnalysis(
    supabase,
    interview,
    { version: 1, kind: "mock", model: EXTERNAL_MODEL_LABEL, interviewId: interview.id, answers, result: evaluation.data },
    "模擬面接の評価",
    evaluation.data.summary,
    evaluation.data.overallScore,
  );
  if (!saved) return { ok: false, error: "評価を保存できませんでした" };
  await log(supabase, interview, "interview.mock_evaluated", `模擬面接（${answers.length}問・評価${evaluation.data.overallScore}点）`);
  revalidateInterview(interview);
  return { ok: true, message: "模擬面接の評価を保存しました" };
}

// ---------------------------------------------------------------- 面接後の記録・振り返り

export async function saveInterviewRecord(input: unknown): Promise<ActionResult> {
  const parsed = interviewRecordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  const loaded = await load(parsed.data.interviewId);
  if (!loaded.ok) return loaded;
  const { supabase, interview } = loaded.data!;
  const { error } = await supabase
    .from("interviews")
    .update({ answers: parsed.data.asked as unknown as Json, reflection: parsed.data.reflection, result: parsed.data.result })
    .eq("id", interview.id);
  if (error) return { ok: false, error: "保存に失敗しました" };
  const resultLabel = INTERVIEW_RESULTS.find((r) => r.value === parsed.data.result)?.label;
  await log(
    supabase,
    interview,
    "interview.recorded",
    interview.result !== parsed.data.result ? `面接の記録を保存（結果：${resultLabel}）` : "面接の記録を保存",
  );
  revalidateInterview(interview);
  return { ok: true, message: "面接の記録を保存しました" };
}

export async function getReflectionPrompt(interviewId: string): Promise<ActionResult<{ prompt: string }>> {
  const loaded = await load(interviewId);
  if (!loaded.ok) return loaded;
  const { supabase, interview } = loaded.data!;
  if (interview.asked.length === 0 && !interview.reflection) return { ok: false, error: "先に面接の記録（聞かれた質問・振り返りメモ）を保存してください" };
  const base = await baseContext(supabase, interview);
  if (!base) return { ok: false, error: "応募先が見つかりません" };
  return {
    ok: true,
    data: {
      prompt: buildReflectionPrompt({
        stageLabel: base.stageLabel,
        profileContext: base.profileContext,
        posting: base.app.posting,
        asked: interview.asked,
        reflection: interview.reflection,
        resultLabel: INTERVIEW_RESULTS.find((r) => r.value === interview.result)?.label ?? "未記録",
      }),
    },
  };
}

export async function saveReflectionAnswer(interviewId: string, text: string): Promise<ActionResult> {
  const loaded = await load(interviewId);
  if (!loaded.ok) return loaded;
  const { supabase, interview } = loaded.data!;
  const invalid = checkPaste(text);
  if (invalid) return { ok: false, error: invalid };
  const parsed = parsePastedJson(reflectionAnswerSchema, text);
  if (!parsed.ok) return parsed;
  const saved = await saveAnalysis(
    supabase,
    interview,
    { version: 1, kind: "reflection", model: EXTERNAL_MODEL_LABEL, interviewId: interview.id, result: parsed.data },
    "面接の振り返り",
    parsed.data.summary,
    null,
  );
  if (!saved) return { ok: false, error: "振り返りを保存できませんでした" };
  await log(supabase, interview, "interview.reflected", "AIで振り返り");
  revalidateInterview(interview);
  return { ok: true, message: "振り返りを保存しました" };
}
