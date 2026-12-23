import { z } from "zod";

/**
 * プロフィール関連の入力検証。
 * フォーム（FormData）は文字列で届くため、空文字→null 変換などをここで行う。
 */

export const LIMITS = {
  shortText: 100,
  mediumText: 200,
  longText: 4000,
  listItems: 20,
  listItemLength: 50,
} as const;

// 空文字・未送信（フォームに存在しない項目）は null として扱う
export const emptyToNull = (value: unknown) =>
  value === undefined || (typeof value === "string" && value.trim() === "") ? null : value;

export const trimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: `${max}文字以内で入力してください` });

export const optionalText = (max: number) =>
  z.preprocess(emptyToNull, trimmed(max).nullable());

export const optionalInt = (min: number, max: number, label: string) =>
  z.preprocess(
    emptyToNull,
    z.coerce
      .number({ message: `${label}は数値で入力してください` })
      .int({ message: `${label}は整数で入力してください` })
      .min(min, { message: `${label}は${min}以上で入力してください` })
      .max(max, { message: `${label}は${max}以下で入力してください` })
      .nullable(),
  );

/** 「、」「,」改行区切りの文字列を配列に（前後空白除去・重複除去） */
export function splitList(raw: unknown): string[] {
  if (Array.isArray(raw)) return splitList(raw.join("\n"));
  if (typeof raw !== "string") return [];
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of raw.split(/[,、，\n]/)) {
    const item = part.trim();
    if (item && !seen.has(item)) {
      seen.add(item);
      items.push(item);
    }
  }
  return items;
}

export const listField = (label: string, maxItems: number = LIMITS.listItems, maxLength: number = LIMITS.listItemLength) =>
  z.preprocess(
    splitList,
    z
      .array(
        z.string().max(maxLength, { message: `${label}の各項目は${maxLength}文字以内にしてください` }),
      )
      .max(maxItems, { message: `${label}は${maxItems}件以内にしてください` }),
  );

/** YYYY-MM（input type="month"） */
const yearMonth = z.preprocess(
  emptyToNull,
  z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: "年月の形式が正しくありません" })
    .nullable(),
);

export const basicInfoSchema = z.object({
  fullName: optionalText(LIMITS.shortText),
  age: optionalInt(15, 100, "年齢"),
  location: optionalText(LIMITS.shortText),
});
export type BasicInfoInput = z.infer<typeof basicInfoSchema>;

export const preferencesSchema = z
  .object({
    desiredJobTypes: listField("希望職種"),
    desiredLocations: listField("希望勤務地"),
    desiredSalaryMin: optionalInt(0, 10000, "希望年収（下限）"),
    desiredSalaryMax: optionalInt(0, 10000, "希望年収（上限）"),
    jobChangeReason: optionalText(LIMITS.longText),
    priorities: listField("重視する条件"),
  })
  .refine(
    (v) =>
      v.desiredSalaryMin === null ||
      v.desiredSalaryMax === null ||
      v.desiredSalaryMin <= v.desiredSalaryMax,
    { message: "希望年収の下限は上限以下にしてください", path: ["desiredSalaryMax"] },
  );
export type PreferencesInput = z.infer<typeof preferencesSchema>;

export const careerSchema = z
  .object({
    id: z.preprocess(emptyToNull, z.uuid().nullable()),
    kind: z.enum(["work", "education"], { message: "種類を選択してください" }),
    organization: trimmed(LIMITS.mediumText).min(1, { message: "会社名・学校名を入力してください" }),
    title: optionalText(LIMITS.mediumText),
    startDate: yearMonth,
    endDate: yearMonth,
    isCurrent: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
    description: optionalText(LIMITS.longText),
  })
  .refine((v) => !v.isCurrent || v.endDate === null, {
    message: "在籍中の場合は終了年月を空にしてください",
    path: ["endDate"],
  })
  .refine((v) => !v.startDate || !v.endDate || v.startDate <= v.endDate, {
    message: "終了年月は開始年月以降にしてください",
    path: ["endDate"],
  });
export type CareerInput = z.infer<typeof careerSchema>;

export const skillSchema = z.object({
  id: z.preprocess(emptyToNull, z.uuid().nullable()),
  category: z.enum(["skill", "certification"], { message: "種類を選択してください" }),
  name: trimmed(LIMITS.shortText).min(1, { message: "名称を入力してください" }),
  level: optionalInt(1, 5, "習熟度"),
  years: z.preprocess(
    emptyToNull,
    z.coerce
      .number({ message: "経験年数は数値で入力してください" })
      .min(0, { message: "経験年数は0以上で入力してください" })
      .max(60, { message: "経験年数は60以下で入力してください" })
      .multipleOf(0.5, { message: "経験年数は0.5年単位で入力してください" })
      .nullable(),
  ),
});
export type SkillInput = z.infer<typeof skillSchema>;

export const idSchema = z.uuid({ message: "IDが正しくありません" });

/** YYYY-MM → DBのdate（YYYY-MM-01） */
export function yearMonthToDate(value: string | null): string | null {
  return value ? `${value}-01` : null;
}

/** DBのdate（YYYY-MM-DD）→ YYYY-MM */
export function dateToYearMonth(value: string | null): string | null {
  return value ? value.slice(0, 7) : null;
}

/** FormData をプレーンオブジェクトに（同名キーが複数あれば配列） */
export function formDataToObject(formData: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("$ACTION")) continue;
    const v = typeof value === "string" ? value : value.name;
    if (key in result) {
      const prev = result[key];
      result[key] = Array.isArray(prev) ? [...prev, v] : [prev, v];
    } else {
      result[key] = v;
    }
  }
  return result;
}
