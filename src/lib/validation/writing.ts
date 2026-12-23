import { z } from "zod";
import { emptyToNull, idSchema, optionalText } from "@/lib/validation/profile";
import type { DocType } from "@/types/database";

export const WRITING_LIMITS = { content: 30000, title: 200, request: 1000, note: 2000 } as const;

/** 作成できる書類の種類（document_versions.doc_type） */
export const DOC_TYPES: { value: DocType; label: string; needsApplication: boolean; hint: string }[] = [
  { value: "self_pr", label: "自己PR", needsApplication: false, hint: "経歴・強みから作成。応募先を選ぶとその企業向けにします" },
  { value: "motivation", label: "志望動機", needsApplication: true, hint: "応募先の求人・企業研究をもとに作成します" },
  { value: "cv", label: "職務経歴書", needsApplication: false, hint: "職歴・スキルから作成。アップロードした書類を元にもできます" },
  { value: "resume", label: "履歴書（志望動機・自己PR欄など）", needsApplication: false, hint: "履歴書の文章欄を作成します" },
  { value: "interview_answer", label: "面接回答", needsApplication: false, hint: "よく聞かれる質問への回答を作成します" },
  { value: "other", label: "その他", needsApplication: false, hint: "依頼内容に書いた文章を作成します" },
];
export const docTypeLabel = (t: DocType) => DOC_TYPES.find((d) => d.value === t)?.label ?? "書類";

const docTypeSchema = z.enum(["resume", "cv", "self_pr", "motivation", "interview_answer", "other"], {
  message: "書類の種類を選択してください",
});
const optionalId = z.preprocess(emptyToNull, idSchema.nullable());
const content = z
  .string()
  .transform((v) => v.trim())
  .pipe(
    z
      .string()
      .min(1, { message: "本文を入力してください" })
      .max(WRITING_LIMITS.content, { message: `本文は${WRITING_LIMITS.content}文字以内にしてください` }),
  );

const withApplicationRule = <T extends { docType: DocType; applicationId: string | null }>(v: T) =>
  v.docType !== "motivation" || v.applicationId !== null;
const applicationRule = { message: "志望動機は応募先を選んでください", path: ["applicationId"] };

/** AIで作成するための依頼 */
export const draftRequestSchema = z
  .object({
    docType: docTypeSchema,
    applicationId: optionalId,
    documentId: optionalId,
    request: optionalText(WRITING_LIMITS.request),
  })
  .refine(withApplicationRule, applicationRule);
export type DraftRequest = z.infer<typeof draftRequestSchema>;

/** 自分で書いて保存（新しい書類） */
export const manualDraftSchema = z
  .object({
    docType: docTypeSchema,
    applicationId: optionalId,
    title: optionalText(WRITING_LIMITS.title),
    content,
  })
  .refine(withApplicationRule, applicationRule);

/** 新しい版を保存（本人が編集） */
export const saveVersionSchema = z.object({
  groupId: idSchema,
  content,
  changeNote: optionalText(WRITING_LIMITS.note),
});

/** AIで改善するための依頼 */
export const improveRequestSchema = z.object({
  groupId: idSchema,
  request: optionalText(WRITING_LIMITS.request),
});
