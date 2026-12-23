import "server-only";

import type { AppSupabaseClient } from "@/lib/auth";
import { getStatusMeta } from "@/lib/constants/application-status";
import { logActivity } from "@/lib/data/activity";
import type { CreateApplicationInput } from "@/lib/validation/jobs";
import type { Json } from "@/types/database";

export class JobServiceError extends Error {}

/** 選考に進んだ（応募済み〜内定）ステータスか。応募日の自動記録に使う */
export function isAppliedStage(status: CreateApplicationInput["status"]): boolean {
  const stage = getStatusMeta(status).stage;
  return stage === "in_progress" || stage === "offered";
}

/** 同名の企業があれば再利用し、なければ作成する */
async function findOrCreateCompany(
  supabase: AppSupabaseClient,
  input: Pick<CreateApplicationInput, "companyName" | "industry" | "websiteUrl">,
): Promise<{ id: string; created: boolean }> {
  const { data: existing, error } = await supabase
    .from("companies")
    .select("id, industry, website_url")
    .eq("name", input.companyName)
    .limit(1)
    .maybeSingle();
  if (error) throw new JobServiceError("企業を保存できませんでした");
  if (existing) {
    // 未入力の項目だけ補う
    const patch = {
      ...(existing.industry ? {} : input.industry ? { industry: input.industry } : {}),
      ...(existing.website_url ? {} : input.websiteUrl ? { website_url: input.websiteUrl } : {}),
    };
    if (Object.keys(patch).length) await supabase.from("companies").update(patch).eq("id", existing.id);
    return { id: existing.id, created: false };
  }
  const { data, error: insertError } = await supabase
    .from("companies")
    .insert({ name: input.companyName, industry: input.industry, website_url: input.websiteUrl })
    .select("id")
    .single();
  if (insertError) throw new JobServiceError("企業を保存できませんでした");
  return { id: data.id, created: true };
}

function sourceOf(input: Pick<CreateApplicationInput, "source" | "url">): string {
  if (input.source) return input.source;
  if (input.url) return new URL(input.url).hostname;
  return "手動登録";
}

/**
 * 応募先（企業・求人・選考状況）を登録する。途中で失敗したら作成した行を消す。
 */
export async function createApplicationRecords(
  supabase: AppSupabaseClient,
  input: CreateApplicationInput,
  options: { memo?: string | null; rawData?: Record<string, unknown> | null; logSummary?: string } = {},
): Promise<string> {
  const company = await findOrCreateCompany(supabase, input);
  const rollback = async (postingId?: string) => {
    if (postingId) await supabase.from("job_postings").delete().eq("id", postingId);
    if (company.created) await supabase.from("companies").delete().eq("id", company.id);
  };

  const { data: posting, error: postingError } = await supabase
    .from("job_postings")
    .insert({
      company_id: company.id,
      title: input.title,
      url: input.url,
      source: sourceOf(input),
      location: input.location,
      employment_type: input.employmentType,
      remote_policy: input.remotePolicy,
      salary_min: input.salaryMin,
      salary_max: input.salaryMax,
      description: input.description,
      required_skills: input.requiredSkills,
      preferred_skills: input.preferredSkills,
      fetched_at: input.fetchedAt,
      raw_data: (options.rawData ?? null) as Json,
    })
    .select("id")
    .single();
  if (postingError) {
    await rollback();
    throw new JobServiceError("求人を保存できませんでした");
  }

  const { data: app, error: appError } = await supabase
    .from("applications")
    .insert({
      company_id: company.id,
      job_posting_id: posting.id,
      status: input.status,
      priority: input.priority,
      match_score: input.matchScore,
      applied_at: isAppliedStage(input.status) ? new Date().toISOString() : null,
      memo: options.memo ?? null,
    })
    .select("id")
    .single();
  if (appError) {
    await rollback(posting.id);
    throw new JobServiceError("応募先を保存できませんでした");
  }

  await logActivity(supabase, {
    action: "application.created",
    entityType: "application",
    entityId: app.id,
    summary: options.logSummary ?? `${input.companyName}を登録（${getStatusMeta(input.status).label}）`,
  });
  return app.id;
}

/** 応募先を削除する。求人と、他の応募先で使っていない企業も削除する（AI分析・面接予定も連動して削除） */
export async function deleteApplicationRecords(supabase: AppSupabaseClient, id: string): Promise<string | null> {
  const { data: row, error } = await supabase
    .from("applications")
    .select("id, company_id, job_posting_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new JobServiceError("削除に失敗しました");
  if (!row) return null;
  const { data: company } = await supabase.from("companies").select("name").eq("id", row.company_id).maybeSingle();

  const { error: delError } = await supabase.from("applications").delete().eq("id", id);
  if (delError) throw new JobServiceError("削除に失敗しました");
  if (row.job_posting_id) await supabase.from("job_postings").delete().eq("id", row.job_posting_id);
  // 企業の削除は応募先も連動して消すため、他の応募先がないことを確認できた場合だけ削除する
  const { data: remaining, error: remainingError } = await supabase
    .from("applications")
    .select("id")
    .eq("company_id", row.company_id)
    .limit(1);
  if (!remainingError && remaining && remaining.length === 0) {
    await supabase.from("companies").delete().eq("id", row.company_id);
  }
  return company?.name ?? "応募先";
}
