"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { getWritableContext } from "@/lib/action-context";
import { AI_MODEL, createAnthropicClient } from "@/lib/ai/config";
import { MAX_PASTE_LENGTH, parsePastedJson } from "@/lib/ai/prompt-export";
import { buildResumePrompt, extractResume, ResumeExtractionError, resumeExtractionSchema, type StoredExtraction } from "@/lib/ai/resume-extraction";
import { logActivity } from "@/lib/data/activity";
import { getDocumentRow } from "@/lib/data/profile";
import { applyExtractionSchema, planExtractionApply } from "@/lib/documents/apply-extraction";
import { extractDocumentText } from "@/lib/documents/extract-text";
import {
  DOCUMENT_FILE_TYPES,
  DOCUMENT_KINDS,
  detectFileType,
  fileTypeFromName,
  isOwnStoragePath,
  MAX_DOCUMENT_BYTES,
} from "@/lib/documents/file-types";
import { idSchema } from "@/lib/validation/profile";
import type { Json } from "@/types/database";

const BUCKET = "documents";
const PROFILE_PATH = "/profile";

const kindSchema = z.enum(DOCUMENT_KINDS.map((k) => k.value) as ["cv", "resume", "other"]);

const registerSchema = z.object({
  storagePath: z.string().max(200),
  fileName: z.string().trim().min(1).max(255),
  title: z.string().trim().min(1, { message: "書類名を入力してください" }).max(100),
  kind: kindSchema,
});

/**
 * ブラウザから Storage にアップロードしたファイルを登録する。
 * サーバー側でファイルの実体（サイズ・形式）を検証し、テキストを抽出する。
 */
export async function registerDocument(input: z.input<typeof registerSchema>): Promise<ActionResult<{ id: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const { supabase, user } = ctx;

  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "入力内容を確認してください" };
  const { storagePath, fileName, title, kind } = parsed.data;

  if (!isOwnStoragePath(storagePath, user.id)) {
    return { ok: false, error: "アップロード先が正しくありません" };
  }

  const removeUploaded = () => supabase.storage.from(BUCKET).remove([storagePath]);

  const { data: blob, error: downloadError } = await supabase.storage.from(BUCKET).download(storagePath);
  if (downloadError || !blob) return { ok: false, error: "アップロードしたファイルが見つかりません" };

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const detected = detectFileType(bytes);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_DOCUMENT_BYTES || !detected || detected !== fileTypeFromName(fileName)) {
    await removeUploaded();
    return { ok: false, error: "ファイル形式またはサイズが正しくありません（PDF・Word、10MBまで）" };
  }

  const { data: row, error: insertError } = await supabase
    .from("documents")
    .insert({
      kind,
      title,
      storage_path: storagePath,
      file_name: fileName,
      mime_type: DOCUMENT_FILE_TYPES[detected].mime,
      size_bytes: bytes.byteLength,
      extraction_status: "processing",
    })
    .select("id")
    .single();
  if (insertError) {
    await removeUploaded();
    return { ok: false, error: "書類の登録に失敗しました" };
  }

  const extraction = await extractDocumentText(bytes, detected);
  await supabase
    .from("documents")
    .update(
      extraction.ok
        ? { extraction_status: "done", extracted_text: extraction.text, extraction_error: null }
        : { extraction_status: "failed", extracted_text: null, extraction_error: extraction.error },
    )
    .eq("id", row.id);

  await logActivity(supabase, {
    action: "document.uploaded",
    entityType: "document",
    entityId: row.id,
    summary: `書類「${title}」をアップロード`,
  });
  revalidatePath(PROFILE_PATH);
  return {
    ok: true,
    data: { id: row.id },
    message: extraction.ok ? "アップロードしました" : `アップロードしました（${extraction.error}）`,
  };
}

const updateSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, { message: "書類名を入力してください" }).max(100),
  kind: kindSchema,
});

export async function updateDocument(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "入力内容を確認してください" };

  const { data, error } = await ctx.supabase
    .from("documents")
    .update({ title: parsed.data.title, kind: parsed.data.kind })
    .eq("id", parsed.data.id)
    .select("id");
  if (error) return { ok: false, error: "保存に失敗しました" };
  if (!data?.length) return { ok: false, error: "書類が見つかりません" };

  await logActivity(ctx.supabase, { action: "document.updated", entityType: "document", entityId: parsed.data.id, summary: "書類情報を更新" });
  revalidatePath(PROFILE_PATH);
  return { ok: true, message: "保存しました" };
}

/** 書類を削除する（元ファイル・抽出データ・関連する変更履歴を含む） */
export async function deleteDocument(id: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "IDが正しくありません" };

  const doc = await getDocumentRow(ctx.supabase, parsedId.data);
  if (!doc) return { ok: false, error: "書類が見つかりません" };

  const { error: storageError } = await ctx.supabase.storage.from(BUCKET).remove([doc.storage_path]);
  if (storageError) return { ok: false, error: "ファイルの削除に失敗しました" };

  const { error } = await ctx.supabase.from("documents").delete().eq("id", doc.id);
  if (error) return { ok: false, error: "削除に失敗しました" };

  await logActivity(ctx.supabase, { action: "document.deleted", entityType: "document", entityId: doc.id, summary: `書類「${doc.title}」を削除` });
  revalidatePath(PROFILE_PATH);
  return { ok: true, message: "削除しました" };
}

/** 抽出テキストをAIで解析し、プロフィール候補を保存する（本人の操作で実行） */
export async function analyzeDocument(id: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "IDが正しくありません" };

  const client = createAnthropicClient();
  if (!client) return { ok: false, error: "AI機能が未設定です（ANTHROPIC_API_KEY を設定してください）" };

  const doc = await getDocumentRow(ctx.supabase, parsedId.data);
  if (!doc) return { ok: false, error: "書類が見つかりません" };
  if (doc.extraction_status !== "done" || !doc.extracted_text) {
    return { ok: false, error: "この書類はテキストを抽出できていないため解析できません" };
  }
  if (doc.ai_parse_status === "processing") return { ok: false, error: "解析中です。しばらくお待ちください" };

  await ctx.supabase.from("documents").update({ ai_parse_status: "processing", ai_parse_error: null }).eq("id", doc.id);

  try {
    const stored = await extractResume(client, doc.extracted_text, AI_MODEL);
    await ctx.supabase
      .from("documents")
      .update({
        ai_parse_status: "done",
        ai_parsed_at: stored.parsedAt,
        extracted_data: stored as unknown as Json,
        applied_at: null,
      })
      .eq("id", doc.id);
    await logActivity(ctx.supabase, { action: "document.analyzed", entityType: "document", entityId: doc.id, summary: `書類「${doc.title}」をAIで解析` });
    revalidatePath(PROFILE_PATH);
    return { ok: true, message: "解析が完了しました。内容を確認してください" };
  } catch (error) {
    const message =
      error instanceof ResumeExtractionError ? error.message : "AIの解析に失敗しました。時間をおいて再度お試しください";
    if (!(error instanceof ResumeExtractionError)) console.error("document analysis failed:", (error as Error)?.name);
    await ctx.supabase.from("documents").update({ ai_parse_status: "failed", ai_parse_error: message }).eq("id", doc.id);
    revalidatePath(PROFILE_PATH);
    return { ok: false, error: message };
  }
}

/** 解析できる書類を取得する（本人の書類・テキスト抽出済み） */
async function getParsableDocument(supabase: Parameters<typeof getDocumentRow>[0], id: string) {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false as const, error: "IDが正しくありません" };
  const doc = await getDocumentRow(supabase, parsedId.data);
  if (!doc) return { ok: false as const, error: "書類が見つかりません" };
  if (doc.extraction_status !== "done" || !doc.extracted_text) {
    return { ok: false as const, error: "この書類はテキストを抽出できていないため解析できません" };
  }
  return { ok: true as const, doc: { ...doc, extracted_text: doc.extracted_text } };
}

/** 書類解析：任意のAIに貼り付けるプロンプトを作る（連絡先は伏せ字） */
export async function getDocumentPrompt(id: string): Promise<ActionResult<{ prompt: string }>> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const found = await getParsableDocument(ctx.supabase, id);
  if (!found.ok) return found;
  return { ok: true, data: { prompt: buildResumePrompt(found.doc.extracted_text).prompt } };
}

/** 書類解析：AIの回答（JSON）を検証し、確認画面用の解析結果として保存する */
export async function saveDocumentAnswer(id: string, text: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const found = await getParsableDocument(ctx.supabase, id);
  if (!found.ok) return found;
  if (typeof text !== "string" || !text.trim()) return { ok: false, error: "AIの回答を貼り付けてください" };
  if (text.length > MAX_PASTE_LENGTH) return { ok: false, error: `AIの回答は${MAX_PASTE_LENGTH}文字以内にしてください` };

  const parsed = parsePastedJson(resumeExtractionSchema, text);
  if (!parsed.ok) return parsed;

  const stored: StoredExtraction = {
    version: 1,
    model: "external",
    parsedAt: new Date().toISOString(),
    redactedCount: buildResumePrompt(found.doc.extracted_text).redactedCount,
    result: parsed.data,
  };
  const { error } = await ctx.supabase
    .from("documents")
    .update({
      ai_parse_status: "done",
      ai_parse_error: null,
      ai_parsed_at: stored.parsedAt,
      extracted_data: stored as unknown as Json,
      applied_at: null,
    })
    .eq("id", found.doc.id);
  if (error) return { ok: false, error: "解析結果を保存できませんでした" };

  await logActivity(ctx.supabase, { action: "document.analyzed", entityType: "document", entityId: found.doc.id, summary: `書類「${found.doc.title}」の解析結果を保存` });
  revalidatePath(PROFILE_PATH);
  return { ok: true, message: "解析結果を保存しました。内容を確認してください" };
}

/** 本人が確認・修正したAI抽出結果をプロフィールに反映する */
export async function applyExtraction(input: unknown): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const { supabase, user } = ctx;

  const parsed = applyExtractionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "入力内容を確認してください" };
  }

  const doc = await getDocumentRow(supabase, parsed.data.documentId);
  if (!doc || doc.ai_parse_status !== "done") return { ok: false, error: "解析結果が見つかりません" };

  const { data: existingSkills, error: skillsError } = await supabase.from("skills").select("name");
  if (skillsError) return { ok: false, error: "反映に失敗しました" };

  const plan = planExtractionApply(parsed.data, (existingSkills ?? []).map((s) => s.name));

  if (plan.profile) {
    const { error } = await supabase.from("profiles").upsert({ user_id: user.id, ...plan.profile }, { onConflict: "user_id" });
    if (error) return { ok: false, error: "基本情報の反映に失敗しました" };
  }
  if (plan.careers.length > 0) {
    const { error } = await supabase.from("career_histories").insert(plan.careers);
    if (error) return { ok: false, error: "職歴・学歴の反映に失敗しました" };
  }
  if (plan.skills.length > 0) {
    const { error } = await supabase.from("skills").insert(plan.skills);
    if (error) return { ok: false, error: "スキル・資格の反映に失敗しました" };
  }

  await supabase.from("documents").update({ applied_at: new Date().toISOString() }).eq("id", doc.id);

  const counts = `職歴・学歴${plan.careers.length}件、スキル・資格${plan.skills.length}件`;
  await logActivity(supabase, {
    action: "profile.imported",
    entityType: "document",
    entityId: doc.id,
    summary: `書類「${doc.title}」の解析結果をプロフィールに反映（${counts}）`,
  });
  revalidatePath(PROFILE_PATH);
  return {
    ok: true,
    message:
      `プロフィールに反映しました（${counts}）` +
      (plan.skippedSkills.length > 0 ? `。登録済みのスキル${plan.skippedSkills.length}件はスキップしました` : ""),
  };
}
