"use server";

import { revalidatePath } from "next/cache";
import { getWritableContext } from "@/lib/action-context";
import { type ActionResult, toFieldErrors } from "@/lib/action-result";
import { MAX_PASTE_LENGTH, parsePastedJson } from "@/lib/ai/prompt-export";
import { profileContextWithAnalysis } from "@/lib/agent/profile-context";
import type { AppSupabaseClient } from "@/lib/auth";
import { logActivity } from "@/lib/data/activity";
import { getDraft } from "@/lib/data/writing";
import { loadApplicationContext } from "@/lib/jobs/application-context";
import { draftAnswerSchema, improveAnswerSchema } from "@/lib/writing/ai-schemas";
import { buildDraftPrompt, buildImprovePrompt } from "@/lib/writing/prompts";
import {
  docTypeLabel,
  type DraftRequest,
  draftRequestSchema,
  improveRequestSchema,
  manualDraftSchema,
  saveVersionSchema,
  WRITING_LIMITS,
} from "@/lib/validation/writing";
import { formDataToObject, idSchema } from "@/lib/validation/profile";
import type { DocType } from "@/types/database";

const INVALID = "入力内容を確認してください";
const BASE_DOCUMENT_MAX = 20000;

function revalidateWriting(groupId?: string, applicationId?: string | null) {
  revalidatePath("/profile");
  revalidatePath("/");
  if (groupId) revalidatePath(`/profile/writing/${groupId}`);
  if (applicationId) revalidatePath(`/jobs/${applicationId}`);
}

function checkPaste(text: unknown): string | null {
  if (typeof text !== "string" || !text.trim()) return "AIの回答を貼り付けてください";
  if (text.length > MAX_PASTE_LENGTH) return `AIの回答は${MAX_PASTE_LENGTH}文字以内にしてください`;
  return null;
}

const note = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join("\n").slice(0, WRITING_LIMITS.note) || null;
const listNote = (label: string, items: string[]) => (items.length ? `${label}：${items.join(" / ")}` : null);

async function logDraft(
  supabase: AppSupabaseClient,
  d: { groupId: string; docType: DocType; applicationId: string | null },
  action: string,
  summary: string,
) {
  await logActivity(supabase, {
    action,
    // 応募先に紐づく書類は応募履歴にも表示する
    entityType: d.applicationId ? "application" : "document_draft",
    entityId: d.applicationId ?? d.groupId,
    summary: `${docTypeLabel(d.docType)}：${summary}`,
    metadata: { groupId: d.groupId },
  });
}

/** 応募先・元の書類を読み込んでプロンプトを作る */
async function draftPromptFor(supabase: AppSupabaseClient, req: DraftRequest): Promise<ActionResult<{ prompt: string }>> {
  let posting: string | null = null;
  if (req.applicationId) {
    const ctx = await loadApplicationContext(supabase, req.applicationId);
    if (!ctx) return { ok: false, error: "応募先が見つかりません" };
    posting = [ctx.posting, ctx.research ? `<company_research>\n${ctx.research}\n</company_research>` : ""].filter(Boolean).join("\n\n");
  }
  let baseDocument: string | null = null;
  if (req.documentId) {
    const { data: doc } = await supabase.from("documents").select("extracted_text").eq("id", req.documentId).maybeSingle();
    if (!doc) return { ok: false, error: "元にする書類が見つかりません" };
    if (!doc.extracted_text) return { ok: false, error: "元にする書類から文字を読み取れていません" };
    baseDocument = doc.extracted_text.slice(0, BASE_DOCUMENT_MAX);
  }
  const profileContext = await profileContextWithAnalysis(supabase);
  return { ok: true, data: { prompt: buildDraftPrompt({ docType: req.docType, profileContext, posting, baseDocument, request: req.request }) } };
}

/** 書類作成：任意のAIに貼り付けるプロンプト（保存はしない） */
export async function getDraftPrompt(input: unknown): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = draftRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  return draftPromptFor(ctx.supabase, parsed.data);
}

/** 書類作成：AIの回答を第1版として保存 */
export async function saveDraftAnswer(input: unknown, text: string): Promise<ActionResult<{ groupId: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const req = draftRequestSchema.safeParse(input);
  if (!req.success) return { ok: false, error: req.error.issues[0]?.message ?? INVALID };
  const invalid = checkPaste(text);
  if (invalid) return { ok: false, error: invalid };
  const parsed = parsePastedJson(draftAnswerSchema, text);
  if (!parsed.ok) return parsed;

  const { data, error } = await ctx.supabase
    .from("document_versions")
    .insert({
      doc_type: req.data.docType,
      application_id: req.data.applicationId,
      document_id: req.data.documentId,
      title: parsed.data.title.trim().slice(0, WRITING_LIMITS.title) || null,
      version: 1,
      content: parsed.data.content.trim(),
      change_note: note("AIで作成", listNote("工夫した点", parsed.data.points), listNote("確認したいこと", parsed.data.missingInfo)),
      created_by: "ai",
    })
    .select("group_id")
    .single();
  // 他人の応募先・書類を指定した場合は所有者チェック（トリガー）で拒否される
  if (error) return { ok: false, error: "書類を保存できませんでした" };
  const d = { groupId: data.group_id, docType: req.data.docType, applicationId: req.data.applicationId };
  await logDraft(ctx.supabase, d, "draft.created", "AIで下書きを作成");
  revalidateWriting(d.groupId, d.applicationId);
  return { ok: true, data: { groupId: d.groupId }, message: "下書きを保存しました" };
}

/** 自分で書いた文章を新しい書類として保存 */
export async function createManualDraft(_prev: ActionResult, formData: FormData): Promise<ActionResult<{ groupId: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = manualDraftSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: INVALID, fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const { data, error } = await ctx.supabase
    .from("document_versions")
    .insert({ doc_type: v.docType, application_id: v.applicationId, title: v.title, version: 1, content: v.content, created_by: "user" })
    .select("group_id")
    .single();
  if (error) return { ok: false, error: "書類を保存できませんでした" };
  const d = { groupId: data.group_id, docType: v.docType, applicationId: v.applicationId };
  await logDraft(ctx.supabase, d, "draft.created", "自分で作成");
  revalidateWriting(d.groupId, d.applicationId);
  return { ok: true, data: { groupId: d.groupId }, message: "保存しました" };
}

/** 次の版を追加する（版番号は最新＋1） */
async function addVersion(
  supabase: AppSupabaseClient,
  groupId: string,
  values: { content: string; changeNote: string | null; createdBy: "user" | "ai" },
): Promise<ActionResult<{ version: number }>> {
  const draft = await getDraft(supabase, groupId);
  if (!draft) return { ok: false, error: "書類が見つかりません" };
  const version = draft.latestVersion + 1;
  const { error } = await supabase.from("document_versions").insert({
    group_id: groupId,
    doc_type: draft.docType,
    application_id: draft.applicationId,
    document_id: draft.documentId,
    title: draft.title,
    version,
    content: values.content,
    change_note: values.changeNote,
    created_by: values.createdBy,
  });
  if (error) {
    // 同時に保存した場合など（版番号の重複）
    return { ok: false, error: "保存できませんでした。画面を再読み込みしてからやり直してください" };
  }
  await logDraft(supabase, draft, values.createdBy === "ai" ? "draft.improved" : "draft.edited", `第${version}版を保存（${values.createdBy === "ai" ? "AIで改善" : "本人が編集"}）`);
  revalidateWriting(groupId, draft.applicationId);
  return { ok: true, data: { version } };
}

/** 本人が編集した内容を新しい版として保存 */
export async function saveDraftVersion(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = saveVersionSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, error: INVALID, fieldErrors: toFieldErrors(parsed.error.issues) };
  const res = await addVersion(ctx.supabase, parsed.data.groupId, { content: parsed.data.content, changeNote: parsed.data.changeNote, createdBy: "user" });
  return res.ok ? { ok: true, message: `第${res.data!.version}版として保存しました` } : res;
}

/** AIで改善：プロンプト */
export async function getImprovePrompt(input: unknown): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = improveRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  const draft = await getDraft(ctx.supabase, parsed.data.groupId);
  if (!draft) return { ok: false, error: "書類が見つかりません" };
  let posting: string | null = null;
  if (draft.applicationId) {
    const app = await loadApplicationContext(ctx.supabase, draft.applicationId);
    posting = app?.posting ?? null;
  }
  const profileContext = await profileContextWithAnalysis(ctx.supabase);
  return {
    ok: true,
    data: { prompt: buildImprovePrompt({ docType: draft.docType, profileContext, posting, current: draft.versions[0].content, request: parsed.data.request }) },
  };
}

/** AIで改善：回答を新しい版として保存 */
export async function saveImproveAnswer(groupId: string, text: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const id = idSchema.safeParse(groupId);
  if (!id.success) return { ok: false, error: "IDが正しくありません" };
  const invalid = checkPaste(text);
  if (invalid) return { ok: false, error: invalid };
  const parsed = parsePastedJson(improveAnswerSchema, text);
  if (!parsed.ok) return parsed;
  const res = await addVersion(ctx.supabase, id.data, {
    content: parsed.data.content.trim(),
    changeNote: note("AIで改善", listNote("変更点", parsed.data.changes), listNote("確認したいこと", parsed.data.missingInfo)),
    createdBy: "ai",
  });
  return res.ok ? { ok: true, message: `第${res.data!.version}版として保存しました` } : res;
}

/**
 * 最終確定（または取り消し）。応募書類の最終確定は本人の承認が必要なため、本人の操作でのみ実行する。
 * 1つの書類で確定できる版は1つだけ。
 */
export async function setFinalVersion(versionId: string, final: boolean): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const id = idSchema.safeParse(versionId);
  if (!id.success) return { ok: false, error: "IDが正しくありません" };
  const { data: row } = await ctx.supabase
    .from("document_versions")
    .select("id, group_id, version, doc_type, application_id")
    .eq("id", id.data)
    .maybeSingle();
  if (!row) return { ok: false, error: "書類が見つかりません" };

  const { error: clearError } = await ctx.supabase.from("document_versions").update({ is_final: false }).eq("group_id", row.group_id).eq("is_final", true);
  if (clearError) return { ok: false, error: "保存に失敗しました" };
  if (final) {
    const { error } = await ctx.supabase.from("document_versions").update({ is_final: true }).eq("id", row.id);
    if (error) return { ok: false, error: "保存に失敗しました" };
  }
  await logDraft(
    ctx.supabase,
    { groupId: row.group_id, docType: row.doc_type, applicationId: row.application_id },
    final ? "draft.finalized" : "draft.unfinalized",
    final ? `第${row.version}版を最終版に確定` : "最終版の確定を取り消し",
  );
  revalidateWriting(row.group_id, row.application_id);
  return { ok: true, message: final ? "最終版として確定しました" : "確定を取り消しました" };
}

/** 書類（全版）を削除 */
export async function deleteDraft(groupId: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const id = idSchema.safeParse(groupId);
  if (!id.success) return { ok: false, error: "IDが正しくありません" };
  const draft = await getDraft(ctx.supabase, id.data);
  if (!draft) return { ok: false, error: "書類が見つかりません" };
  const { error } = await ctx.supabase.from("document_versions").delete().eq("group_id", id.data);
  if (error) return { ok: false, error: "削除に失敗しました" };
  await logDraft(ctx.supabase, draft, "draft.deleted", "削除");
  revalidateWriting(undefined, draft.applicationId);
  return { ok: true, message: "削除しました" };
}
