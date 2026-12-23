import { z } from "zod";
import { APPLICATION_STATUSES } from "@/lib/constants/application-status";
import { emptyToNull, idSchema, listField, optionalInt, optionalText, trimmed } from "@/lib/validation/profile";

/**
 * 求人・企業管理（Phase 4）の入力検証。
 */

export const JOB_LIMITS = {
  name: 200,
  short: 100,
  medium: 200,
  url: 2000,
  description: 30000,
  memo: 10000,
  skills: 30,
  skillLength: 100,
} as const;

const STATUS_VALUES = APPLICATION_STATUSES.map((s) => s.value) as [
  (typeof APPLICATION_STATUSES)[number]["value"],
  ...(typeof APPLICATION_STATUSES)[number]["value"][],
];
export const applicationStatusSchema = z.enum(STATUS_VALUES, { message: "選考ステータスを選択してください" });

/** http(s) のURLか（画面にリンクとして表示するため、それ以外は受け付けない） */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

export const httpUrl = z
  .string()
  .trim()
  .max(JOB_LIMITS.url, { message: `URLは${JOB_LIMITS.url}文字以内で入力してください` })
  .refine(isHttpUrl, { message: "http:// または https:// で始まるURLを入力してください" });

export const optionalHttpUrl = z.preprocess(emptyToNull, httpUrl.nullable());

const TIME_ZONE_OFFSET = "+09:00";

/** input type="datetime-local"（日本時間）→ ISO 文字列 */
export function localDateTimeToIso(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(`${value.length === 16 ? `${value}:00` : value}${TIME_ZONE_OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO 文字列 → input type="datetime-local" の値（日本時間） */
export function isoToLocalDateTime(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 16);
}

const localDateTime = z.preprocess(
  emptyToNull,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, { message: "日時の形式が正しくありません" })
    .refine((v) => localDateTimeToIso(v) !== null, { message: "日時が正しくありません" })
    .nullable(),
);

const salaryRange = <T extends { salaryMin: number | null; salaryMax: number | null }>(v: T) =>
  v.salaryMin === null || v.salaryMax === null || v.salaryMin <= v.salaryMax;

/** 求人情報（企業・求人）の項目。新規登録・編集・URLからの登録で共通 */
const postingFields = {
  companyName: trimmed(JOB_LIMITS.name).min(1, { message: "企業名を入力してください" }),
  industry: optionalText(JOB_LIMITS.short),
  websiteUrl: optionalHttpUrl,
  title: trimmed(JOB_LIMITS.medium).min(1, { message: "求人タイトル（職種）を入力してください" }),
  url: optionalHttpUrl,
  source: optionalText(JOB_LIMITS.medium),
  location: optionalText(JOB_LIMITS.medium),
  employmentType: optionalText(JOB_LIMITS.short),
  remotePolicy: optionalText(JOB_LIMITS.medium),
  salaryMin: optionalInt(0, 100000, "年収（下限）"),
  salaryMax: optionalInt(0, 100000, "年収（上限）"),
  requiredSkills: listField("必須スキル", JOB_LIMITS.skills, JOB_LIMITS.skillLength),
  preferredSkills: listField("歓迎スキル", JOB_LIMITS.skills, JOB_LIMITS.skillLength),
  description: optionalText(JOB_LIMITS.description),
};

const salaryMessage = { message: "年収の上限は下限以上にしてください", path: ["salaryMax"] };

/** 応募先の新規登録 */
export const createApplicationSchema = z
  .object({
    ...postingFields,
    status: z.preprocess((v) => emptyToNull(v) ?? "interested", applicationStatusSchema),
    priority: optionalInt(1, 5, "優先度"),
    matchScore: optionalInt(0, 100, "適合度"),
    fetchedAt: z.preprocess(emptyToNull, z.iso.datetime({ offset: true }).nullable()),
  })
  .refine(salaryRange, salaryMessage);
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;

/** 求人情報の編集 */
export const updatePostingSchema = z.object({ id: idSchema, ...postingFields }).refine(salaryRange, salaryMessage);
export type UpdatePostingInput = z.infer<typeof updatePostingSchema>;

/** 選考状況の更新 */
export const updateStatusSchema = z.object({
  id: idSchema,
  status: applicationStatusSchema,
  priority: optionalInt(1, 5, "優先度"),
  responseDeadline: localDateTime,
});
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;

export const memoSchema = z.object({
  id: idSchema,
  memo: z.preprocess(
    (v) => (typeof v === "string" ? v : ""),
    z.string().max(JOB_LIMITS.memo, { message: `メモは${JOB_LIMITS.memo}文字以内で入力してください` }),
  ),
});

export const INTERVIEW_STAGES = [
  { value: "casual", label: "カジュアル面談" },
  { value: "first", label: "一次面接" },
  { value: "second", label: "二次面接" },
  { value: "final", label: "最終面接" },
  { value: "other", label: "その他" },
] as const;
export const INTERVIEW_FORMATS = [
  { value: "online", label: "オンライン" },
  { value: "onsite", label: "対面" },
  { value: "phone", label: "電話" },
] as const;

/** 面接予定 */
export const interviewScheduleSchema = z.object({
  applicationId: idSchema,
  stage: z.enum(["casual", "first", "second", "final", "other"], { message: "面接の種類を選択してください" }),
  scheduledAt: localDateTime.refine((v) => v !== null, { message: "日時を入力してください" }),
  format: z.preprocess(emptyToNull, z.enum(["online", "onsite", "phone"]).nullable()),
  locationOrUrl: optionalText(500),
});
export type InterviewScheduleInput = z.infer<typeof interviewScheduleSchema>;

/** AI求人検索の条件（仕様書5章） */
export const jobSearchConditionsSchema = z.object({
  jobTypes: listField("職種", 10, 50),
  locations: listField("勤務地", 10, 50),
  salaryMin: optionalInt(0, 100000, "希望年収"),
  employmentType: optionalText(JOB_LIMITS.short),
  remote: optionalText(JOB_LIMITS.short),
  requiredSkills: listField("必須スキル", 20, 50),
  preferredSkills: listField("歓迎スキル", 20, 50),
  notes: optionalText(1000),
});
export type JobSearchConditions = z.infer<typeof jobSearchConditionsSchema>;
