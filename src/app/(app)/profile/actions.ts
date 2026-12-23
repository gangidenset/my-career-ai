"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, toFieldErrors } from "@/lib/action-result";
import { getWritableContext } from "@/lib/action-context";
import { logActivity } from "@/lib/data/activity";
import {
  basicInfoSchema,
  careerSchema,
  formDataToObject,
  idSchema,
  preferencesSchema,
  skillSchema,
  yearMonthToDate,
} from "@/lib/validation/profile";

const PROFILE_PATH = "/profile";

const SAVE_FAILED = "保存に失敗しました。時間をおいて再度お試しください。";

export async function saveBasicInfo(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;

  const parsed = basicInfoSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return { ok: false, error: "入力内容を確認してください", fieldErrors: toFieldErrors(parsed.error.issues) };
  }

  const { error } = await ctx.supabase.from("profiles").upsert(
    {
      user_id: ctx.user.id,
      full_name: parsed.data.fullName,
      age: parsed.data.age,
      location: parsed.data.location,
    },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, error: SAVE_FAILED };

  await logActivity(ctx.supabase, { action: "profile.updated", entityType: "profile", summary: "基本情報を更新" });
  revalidatePath(PROFILE_PATH);
  return { ok: true, message: "基本情報を保存しました" };
}

export async function savePreferences(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;

  const parsed = preferencesSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return { ok: false, error: "入力内容を確認してください", fieldErrors: toFieldErrors(parsed.error.issues) };
  }

  const v = parsed.data;
  const { error } = await ctx.supabase.from("profiles").upsert(
    {
      user_id: ctx.user.id,
      desired_job_types: v.desiredJobTypes,
      desired_locations: v.desiredLocations,
      desired_salary_min: v.desiredSalaryMin,
      desired_salary_max: v.desiredSalaryMax,
      job_change_reason: v.jobChangeReason,
      priorities: v.priorities,
    },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, error: SAVE_FAILED };

  await logActivity(ctx.supabase, { action: "profile.updated", entityType: "profile", summary: "希望条件を更新" });
  revalidatePath(PROFILE_PATH);
  return { ok: true, message: "希望条件を保存しました" };
}

export async function saveCareer(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;

  const parsed = careerSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return { ok: false, error: "入力内容を確認してください", fieldErrors: toFieldErrors(parsed.error.issues) };
  }

  const v = parsed.data;
  const values = {
    kind: v.kind,
    organization: v.organization,
    title: v.title,
    start_date: yearMonthToDate(v.startDate),
    end_date: yearMonthToDate(v.endDate),
    is_current: v.isCurrent,
    description: v.description,
  };

  const label = v.kind === "work" ? "職歴" : "学歴";
  if (v.id) {
    const { data, error } = await ctx.supabase
      .from("career_histories")
      .update(values)
      .eq("id", v.id)
      .select("id");
    if (error) return { ok: false, error: SAVE_FAILED };
    if (!data?.length) return { ok: false, error: "対象のデータが見つかりません" };
    await logActivity(ctx.supabase, { action: "career.updated", entityType: "career_history", entityId: v.id, summary: `${label}を更新` });
  } else {
    const { data, error } = await ctx.supabase.from("career_histories").insert(values).select("id").single();
    if (error) return { ok: false, error: SAVE_FAILED };
    await logActivity(ctx.supabase, { action: "career.created", entityType: "career_history", entityId: data.id, summary: `${label}を追加` });
  }

  revalidatePath(PROFILE_PATH);
  return { ok: true, message: `${label}を保存しました` };
}

export async function deleteCareer(id: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "IDが正しくありません" };

  const { data, error } = await ctx.supabase.from("career_histories").delete().eq("id", parsedId.data).select("id");
  if (error) return { ok: false, error: "削除に失敗しました" };
  if (!data?.length) return { ok: false, error: "対象のデータが見つかりません" };

  await logActivity(ctx.supabase, { action: "career.deleted", entityType: "career_history", entityId: parsedId.data, summary: "職歴・学歴を削除" });
  revalidatePath(PROFILE_PATH);
  return { ok: true, message: "削除しました" };
}

export async function saveSkill(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;

  const parsed = skillSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return { ok: false, error: "入力内容を確認してください", fieldErrors: toFieldErrors(parsed.error.issues) };
  }

  const v = parsed.data;
  const values = {
    category: v.category,
    name: v.name,
    level: v.category === "skill" ? v.level : null,
    years_of_experience: v.category === "skill" ? v.years : null,
  };
  const label = v.category === "skill" ? "スキル" : "資格";

  if (v.id) {
    const { data, error } = await ctx.supabase.from("skills").update(values).eq("id", v.id).select("id");
    if (error) return { ok: false, error: SAVE_FAILED };
    if (!data?.length) return { ok: false, error: "対象のデータが見つかりません" };
    await logActivity(ctx.supabase, { action: "skill.updated", entityType: "skill", entityId: v.id, summary: `${label}を更新` });
  } else {
    const { data, error } = await ctx.supabase.from("skills").insert(values).select("id").single();
    if (error) return { ok: false, error: SAVE_FAILED };
    await logActivity(ctx.supabase, { action: "skill.created", entityType: "skill", entityId: data.id, summary: `${label}を追加` });
  }

  revalidatePath(PROFILE_PATH);
  return { ok: true, message: `${label}を保存しました` };
}

export async function deleteSkill(id: string): Promise<ActionResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "IDが正しくありません" };

  const { data, error } = await ctx.supabase.from("skills").delete().eq("id", parsedId.data).select("id");
  if (error) return { ok: false, error: "削除に失敗しました" };
  if (!data?.length) return { ok: false, error: "対象のデータが見つかりません" };

  await logActivity(ctx.supabase, { action: "skill.deleted", entityType: "skill", entityId: parsedId.data, summary: "スキル・資格を削除" });
  revalidatePath(PROFILE_PATH);
  return { ok: true, message: "削除しました" };
}
