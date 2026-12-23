import "server-only";

import type { AppSupabaseClient } from "@/lib/auth";
import { DataAccessError } from "@/lib/data/profile";
import {
  readStoredCompanyResearch,
  readStoredJobAnalysis,
  type StoredCompanyResearch,
  type StoredJobAnalysis,
} from "@/lib/jobs/ai-schemas";
import { INTERVIEW_STAGES } from "@/lib/validation/jobs";
import type { ApplicationRow, CompanyRow, InterviewRow, JobPostingRow } from "@/types/database";
import type { Application, Company, InterviewSchedule, JobPosting } from "@/types/domain";

export function toCompany(row: CompanyRow): Company {
  return { id: row.id, name: row.name, industry: row.industry, overview: row.overview, website: row.website_url };
}

export function toPosting(row: JobPostingRow): JobPosting {
  return {
    id: row.id,
    companyId: row.company_id,
    title: row.title,
    location: row.location,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    employmentType: row.employment_type,
    remotePolicy: row.remote_policy,
    url: row.url,
    source: row.source,
    requiredSkills: row.required_skills,
    preferredSkills: row.preferred_skills,
    description: row.description,
    fetchedAt: row.fetched_at,
  };
}

export function toInterview(row: InterviewRow): InterviewSchedule {
  return {
    id: row.id,
    stage: row.stage,
    scheduledAt: row.scheduled_at,
    format: row.format,
    locationOrUrl: row.location_or_url,
  };
}

export const interviewStageLabel = (stage: InterviewSchedule["stage"]) =>
  INTERVIEW_STAGES.find((s) => s.value === stage)?.label ?? "面接";

/** 次の予定：今後の面接と回答期限のうち最も近いもの */
export function nextEventOf(
  interviews: InterviewSchedule[],
  responseDeadline: string | null,
  now: Date,
): Application["nextEvent"] {
  const events = [
    ...interviews
      .filter((i) => i.scheduledAt && new Date(i.scheduledAt) >= now)
      .map((i) => ({ label: interviewStageLabel(i.stage), date: i.scheduledAt! })),
    ...(responseDeadline && new Date(responseDeadline) >= now ? [{ label: "回答期限", date: responseDeadline }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return events[0] ?? null;
}

function toApplication(
  row: ApplicationRow,
  company: CompanyRow,
  posting: JobPostingRow | undefined,
  interviews: InterviewSchedule[],
  now: Date,
): Application {
  return {
    id: row.id,
    company: toCompany(company),
    posting: posting ? toPosting(posting) : null,
    status: row.status,
    priority: row.priority,
    matchScore: row.match_score,
    appliedAt: row.applied_at,
    responseDeadline: row.response_deadline,
    nextEvent: nextEventOf(interviews, row.response_deadline, now),
    memo: row.memo ?? "",
    updatedAt: row.updated_at,
  };
}

async function loadRelated(supabase: AppSupabaseClient, rows: ApplicationRow[], now: Date) {
  const companyIds = [...new Set(rows.map((r) => r.company_id))];
  const postingIds = rows.map((r) => r.job_posting_id).filter((v): v is string => Boolean(v));
  const appIds = rows.map((r) => r.id);
  const [companies, postings, interviews] = await Promise.all([
    companyIds.length ? supabase.from("companies").select("*").in("id", companyIds) : { data: [], error: null },
    postingIds.length ? supabase.from("job_postings").select("*").in("id", postingIds) : { data: [], error: null },
    appIds.length
      ? supabase.from("interviews").select("*").in("application_id", appIds).order("scheduled_at", { ascending: true })
      : { data: [], error: null },
  ]);
  if (companies.error || postings.error || interviews.error) throw new DataAccessError("応募先を取得できませんでした");
  const companyMap = new Map((companies.data as CompanyRow[]).map((c) => [c.id, c]));
  const postingMap = new Map((postings.data as JobPostingRow[]).map((p) => [p.id, p]));
  const interviewRows = interviews.data as InterviewRow[];
  return rows
    .filter((r) => companyMap.has(r.company_id))
    .map((r) =>
      toApplication(
        r,
        companyMap.get(r.company_id)!,
        r.job_posting_id ? postingMap.get(r.job_posting_id) : undefined,
        interviewRows.filter((i) => i.application_id === r.id).map(toInterview),
        now,
      ),
    );
}

/** 応募先の一覧（更新が新しい順） */
export async function listApplications(supabase: AppSupabaseClient, now = new Date()): Promise<Application[]> {
  const { data, error } = await supabase.from("applications").select("*").order("updated_at", { ascending: false }).limit(500);
  if (error) throw new DataAccessError("応募先を取得できませんでした");
  return loadRelated(supabase, data ?? [], now);
}

export type ApplicationHistoryItem = { id: string; action: string; summary: string; createdAt: string };

export type ScheduledInterview = InterviewSchedule & { past: boolean; result: InterviewRow["result"]; prepared: boolean };

export type ApplicationDetail = Application & {
  interviews: ScheduledInterview[];
  jobAnalysis: { id: string; createdAt: string; stored: StoredJobAnalysis } | null;
  companyResearch: { id: string; createdAt: string; stored: StoredCompanyResearch } | null;
  history: ApplicationHistoryItem[];
};

/** 応募先の詳細（求人・企業研究・AI分析・面接予定・履歴）。見つからなければ null */
export async function getApplicationDetail(
  supabase: AppSupabaseClient,
  id: string,
  now = new Date(),
): Promise<ApplicationDetail | null> {
  const { data: row, error } = await supabase.from("applications").select("*").eq("id", id).maybeSingle();
  if (error) throw new DataAccessError("応募先を取得できませんでした");
  if (!row) return null;

  const [[app], interviews, jobAnalysis, research, history] = await Promise.all([
    loadRelated(supabase, [row], now),
    supabase.from("interviews").select("*").eq("application_id", id).order("scheduled_at", { ascending: true }),
    supabase
      .from("ai_analysis")
      .select("id, created_at, content")
      .eq("application_id", id)
      .eq("analysis_type", "job_posting")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("ai_analysis")
      .select("id, created_at, content")
      .eq("company_id", row.company_id)
      .eq("analysis_type", "company")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("activity_logs")
      .select("id, action, summary, created_at")
      .eq("entity_type", "application")
      .eq("entity_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (!app) return null;
  if (interviews.error || jobAnalysis.error || research.error || history.error) {
    throw new DataAccessError("応募先を取得できませんでした");
  }

  const storedAnalysis = jobAnalysis.data ? readStoredJobAnalysis(jobAnalysis.data.content) : null;
  const storedResearch = research.data ? readStoredCompanyResearch(research.data.content) : null;
  return {
    ...app,
    interviews: (interviews.data ?? []).map((row) => {
      const interview = toInterview(row);
      return {
        ...interview,
        past: interview.scheduledAt !== null && new Date(interview.scheduledAt) < now,
        result: row.result,
        prepared: Array.isArray(row.questions) && row.questions.length > 0,
      };
    }),
    jobAnalysis:
      jobAnalysis.data && storedAnalysis ? { id: jobAnalysis.data.id, createdAt: jobAnalysis.data.created_at, stored: storedAnalysis } : null,
    companyResearch:
      research.data && storedResearch ? { id: research.data.id, createdAt: research.data.created_at, stored: storedResearch } : null,
    history: (history.data ?? []).map((h) => ({ id: h.id, action: h.action, summary: h.summary ?? "", createdAt: h.created_at })),
  };
}
