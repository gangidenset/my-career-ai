import { z } from "zod";
import { careerSchema, skillSchema, yearMonthToDate } from "@/lib/validation/profile";

/**
 * AI抽出結果のうち、本人が確認・修正して選んだ項目をプロフィールに反映するための入力。
 * profile の各キーは「反映する」と選んだ項目だけが含まれる。
 */
export const applyExtractionSchema = z.object({
  documentId: z.uuid(),
  profile: z
    .object({
      fullName: z.string().trim().min(1).max(100).optional(),
      age: z.number().int().min(15).max(100).optional(),
      location: z.string().trim().min(1).max(100).optional(),
    })
    .strict(),
  careers: z.array(careerSchema).max(50, { message: "職歴・学歴は一度に50件までです" }),
  skills: z.array(skillSchema).max(100, { message: "スキル・資格は一度に100件までです" }),
});

export type ApplyExtractionInput = z.infer<typeof applyExtractionSchema>;

export type ApplyPlan = {
  profile: { full_name?: string; age?: number; location?: string } | null;
  careers: {
    kind: "work" | "education";
    organization: string;
    title: string | null;
    start_date: string | null;
    end_date: string | null;
    is_current: boolean;
    description: string | null;
  }[];
  skills: {
    category: "skill" | "certification";
    name: string;
    level: number | null;
    years_of_experience: number | null;
  }[];
  skippedSkills: string[];
};

const normalizeName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, "");

/**
 * 反映内容を組み立てる（純粋関数）。
 * - 既に登録済みのスキル名（大文字小文字・空白を無視）は重複登録しない
 * - 入力内で重複したスキルも1件にまとめる
 */
export function planExtractionApply(
  input: ApplyExtractionInput,
  existingSkillNames: string[],
): ApplyPlan {
  const profile: NonNullable<ApplyPlan["profile"]> = {};
  if (input.profile.fullName !== undefined) profile.full_name = input.profile.fullName;
  if (input.profile.age !== undefined) profile.age = input.profile.age;
  if (input.profile.location !== undefined) profile.location = input.profile.location;

  const seen = new Set(existingSkillNames.map(normalizeName));
  const skills: ApplyPlan["skills"] = [];
  const skippedSkills: string[] = [];
  for (const skill of input.skills) {
    const key = normalizeName(skill.name);
    if (seen.has(key)) {
      skippedSkills.push(skill.name);
      continue;
    }
    seen.add(key);
    skills.push({
      category: skill.category,
      name: skill.name,
      level: skill.category === "skill" ? skill.level : null,
      years_of_experience: skill.category === "skill" ? skill.years : null,
    });
  }

  return {
    profile: Object.keys(profile).length > 0 ? profile : null,
    careers: input.careers.map((c) => ({
      kind: c.kind,
      organization: c.organization,
      title: c.title,
      start_date: yearMonthToDate(c.startDate),
      end_date: yearMonthToDate(c.isCurrent ? null : c.endDate),
      is_current: c.isCurrent,
      description: c.description,
    })),
    skills,
    skippedSkills,
  };
}
