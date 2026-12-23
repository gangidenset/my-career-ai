import "server-only";

import type { AppSupabaseClient } from "@/lib/auth";
import { DataAccessError } from "@/lib/data/profile";
import { readStoredInterviewAnalysis, type StoredInterviewAnalysis } from "@/lib/interviews/ai-schemas";
import { type AskedQuestion, type PrepQuestion, readAskedQuestions, readPrepQuestions } from "@/lib/validation/interviews";
import type { InterviewRow } from "@/types/database";

export type InterviewRecord = {
  id: string;
  applicationId: string;
  stage: InterviewRow["stage"];
  scheduledAt: string | null;
  format: InterviewRow["format"];
  locationOrUrl: string | null;
  prep: PrepQuestion[];
  asked: AskedQuestion[];
  reflection: string | null;
  result: InterviewRow["result"];
};

export type InterviewAnalysisItem = { id: string; createdAt: string; stored: StoredInterviewAnalysis };

export const toInterviewRecord = (row: InterviewRow): InterviewRecord => ({
  id: row.id,
  applicationId: row.application_id,
  stage: row.stage,
  scheduledAt: row.scheduled_at,
  format: row.format,
  locationOrUrl: row.location_or_url,
  prep: readPrepQuestions(row.questions),
  asked: readAskedQuestions(row.answers),
  reflection: row.reflection,
  result: row.result,
});

export async function getInterview(supabase: AppSupabaseClient, id: string): Promise<InterviewRecord | null> {
  const { data, error } = await supabase.from("interviews").select("*").eq("id", id).maybeSingle();
  if (error) throw new DataAccessError("面接を取得できませんでした");
  return data ? toInterviewRecord(data) : null;
}

/** 応募先の面接（日時順） */
export async function listInterviews(supabase: AppSupabaseClient, applicationId: string): Promise<InterviewRecord[]> {
  const { data, error } = await supabase
    .from("interviews")
    .select("*")
    .eq("application_id", applicationId)
    .order("scheduled_at", { ascending: true, nullsFirst: false });
  if (error) throw new DataAccessError("面接を取得できませんでした");
  return (data ?? []).map(toInterviewRecord);
}

/** 面接対策の履歴（模擬面接の評価・振り返り）。新しい順 */
export async function listInterviewAnalyses(supabase: AppSupabaseClient, applicationId: string): Promise<InterviewAnalysisItem[]> {
  const { data, error } = await supabase
    .from("ai_analysis")
    .select("id, created_at, content")
    .eq("application_id", applicationId)
    .eq("analysis_type", "interview")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new DataAccessError("面接対策の履歴を取得できませんでした");
  return (data ?? []).flatMap((r) => {
    const stored = readStoredInterviewAnalysis(r.content);
    return stored ? [{ id: r.id, createdAt: r.created_at, stored }] : [];
  });
}
