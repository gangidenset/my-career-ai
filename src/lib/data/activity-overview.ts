import "server-only";

import { readStoredSuggestions, type StoredSuggestions } from "@/lib/activity/ai-schemas";
import { addDays, startOfTokyoDay, tokyoDate } from "@/lib/activity/dates";
import { activityTypeOf, type ReportLog } from "@/lib/activity/report";
import { interviewsFromNextEvents, type ScheduleInterview } from "@/lib/activity/schedule";
import { sortTasks } from "@/lib/activity/tasks";
import { type AppSupabaseClient, getAuthContext } from "@/lib/auth";
import { interviewStageLabel, listApplications } from "@/lib/data/jobs";
import { DataAccessError } from "@/lib/data/profile";
import {
  SAMPLE_ACTIVITY_LOGS,
  SAMPLE_AI_SUGGESTIONS,
  SAMPLE_APPLICATIONS,
  SAMPLE_TASKS,
  SAMPLE_TODAY,
} from "@/lib/sample-data";
import type { ActivityLogRow, TaskRow } from "@/types/database";
import type { ActivityLog, AiSuggestion, Application, Task } from "@/types/domain";

export function toTask(row: TaskRow, companies: Map<string, string>): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    dueDate: row.due_date,
    priority: row.priority,
    done: row.completed_at !== null,
    completedAt: row.completed_at,
    source: row.source,
    applicationId: row.application_id,
    relatedCompany: row.application_id ? (companies.get(row.application_id) ?? null) : null,
  };
}

const companyNames = (applications: Application[]) => new Map(applications.map((a) => [a.id, a.company.name]));

/** 活動履歴の1行を表示用にする（応募先の操作は会社名とリンクを付ける） */
export function toActivityLog(row: Pick<ActivityLogRow, "id" | "action" | "entity_type" | "entity_id" | "summary" | "created_at">, companies: Map<string, string>): ActivityLog {
  const company = row.entity_type === "application" && row.entity_id ? (companies.get(row.entity_id) ?? null) : null;
  let href: string | null = null;
  if (company) href = `/jobs/${row.entity_id}`;
  else if (row.entity_type === "document_draft" && row.entity_id && !row.action.endsWith(".deleted")) href = `/profile/writing/${row.entity_id}`;
  else if (row.entity_type === "task") href = "/activity/tasks";
  return { id: row.id, summary: row.summary ?? "", createdAt: row.created_at, type: activityTypeOf(row.action), companyName: company, href };
}

export async function listTasks(supabase: AppSupabaseClient, applications: Application[]): Promise<Task[]> {
  const { data, error } = await supabase.from("tasks").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) throw new DataAccessError("タスクを取得できませんでした");
  const companies = companyNames(applications);
  return sortTasks((data as TaskRow[]).map((r) => toTask(r, companies)));
}

/** 予定表用の面接（日時のあるもの・ないもの両方） */
export async function listScheduleInterviews(supabase: AppSupabaseClient): Promise<ScheduleInterview[]> {
  const { data, error } = await supabase.from("interviews").select("id, application_id, stage, scheduled_at").order("scheduled_at", { ascending: true }).limit(500);
  if (error) throw new DataAccessError("面接予定を取得できませんでした");
  return data.map((i) => ({ id: i.id, applicationId: i.application_id, stageLabel: interviewStageLabel(i.stage), scheduledAt: i.scheduled_at }));
}

export type SuggestionSet = { id: string; createdAt: string; basedOn: string; items: AiSuggestion[] };

export function toSuggestionSet(row: { id: string; created_at: string }, stored: StoredSuggestions): SuggestionSet {
  return {
    id: row.id,
    createdAt: row.created_at,
    basedOn: stored.basedOn,
    items: stored.items.map((s, i) => ({
      id: `${row.id}:${i}`,
      priority: s.priority,
      title: s.title,
      reason: s.reason,
      dueDate: s.dueDate,
      relatedCompany: s.relatedCompany,
      applicationId: s.applicationId,
    })),
  };
}

export async function getLatestSuggestions(supabase: AppSupabaseClient): Promise<SuggestionSet | null> {
  const { data, error } = await supabase
    .from("ai_analysis")
    .select("id, created_at, content")
    .eq("analysis_type", "suggestion")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new DataAccessError("AIの提案を取得できませんでした");
  const stored = data ? readStoredSuggestions(data.content) : null;
  return data && stored ? toSuggestionSet(data, stored) : null;
}

/** 期間（日本時間の日付、両端を含む）の活動ログ */
export async function listActivityLogs(
  supabase: AppSupabaseClient,
  { from, to, limit = 1000 }: { from?: string; to?: string; limit?: number },
): Promise<(ReportLog & { row: ActivityLogRow })[]> {
  let query = supabase.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(limit);
  if (from) query = query.gte("created_at", startOfTokyoDay(from).toISOString());
  if (to) query = query.lt("created_at", startOfTokyoDay(addDays(to, 1)).toISOString());
  const { data, error } = await query;
  if (error) throw new DataAccessError("活動履歴を取得できませんでした");
  return (data as ActivityLogRow[]).map((row) => ({ action: row.action, createdAt: row.created_at, metadata: row.metadata, summary: row.summary, row }));
}

export type ActivityOverview = {
  /** 基準日時（ISO）と日本時間の日付。画面ではこれを「現在」として使う */
  now: string;
  today: string;
  applications: Application[];
  tasks: Task[];
  interviews: ScheduleInterview[];
  recent: ActivityLog[];
  suggestions: SuggestionSet | null;
};

/** ホーム・活動管理の画面で使うデータ一式 */
export async function getActivityOverview(supabase: AppSupabaseClient, { now = new Date(), recentLimit = 8 } = {}): Promise<ActivityOverview> {
  const applications = await listApplications(supabase, now);
  const [tasks, interviews, logs, suggestions] = await Promise.all([
    listTasks(supabase, applications),
    listScheduleInterviews(supabase),
    listActivityLogs(supabase, { limit: recentLimit }),
    getLatestSuggestions(supabase),
  ]);
  const companies = companyNames(applications);
  return {
    now: now.toISOString(),
    today: tokyoDate(now),
    applications,
    tasks,
    interviews,
    recent: logs.map((l) => toActivityLog(l.row, companies)),
    suggestions,
  };
}

/** デモモード（サンプルデータ）。基準日はサンプルに合わせて固定 */
export function sampleActivityOverview(): ActivityOverview {
  // サンプルの「次の予定」にある回答期限を、予定表で使う回答期限として扱う
  const applications = SAMPLE_APPLICATIONS.map((a) =>
    a.nextEvent && a.nextEvent.label.includes("期限") ? { ...a, responseDeadline: a.nextEvent.date } : a,
  );
  return {
    now: `${SAMPLE_TODAY}T09:00:00+09:00`,
    today: SAMPLE_TODAY,
    applications,
    tasks: sortTasks(SAMPLE_TASKS),
    interviews: interviewsFromNextEvents(applications),
    recent: SAMPLE_ACTIVITY_LOGS,
    suggestions: { id: "sample", createdAt: `${SAMPLE_TODAY}T08:00:00+09:00`, basedOn: SAMPLE_TODAY, items: SAMPLE_AI_SUGGESTIONS },
  };
}

/** タスクの応募先の選択肢（会社名（求人タイトル）） */
export function applicationOptions(applications: Application[]): { id: string; label: string }[] {
  return applications.map((a) => ({ id: a.id, label: a.posting ? `${a.company.name}（${a.posting.title}）` : a.company.name }));
}

/** ログイン中は実データ、デモモードはサンプル */
export async function loadActivityOverview(): Promise<{ overview: ActivityOverview; editable: boolean }> {
  const ctx = await getAuthContext();
  if (ctx.mode !== "authenticated") return { overview: sampleActivityOverview(), editable: false };
  return { overview: await getActivityOverview(ctx.supabase), editable: true };
}
