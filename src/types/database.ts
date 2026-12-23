import type { ApplicationStatus } from "@/lib/constants/application-status";

/**
 * Supabase のテーブル型（supabase/migrations と対応）。
 * Supabaseプロジェクト接続後は `supabase gen types typescript` の生成結果に置き換え可能。
 * 現在はアプリで使用するテーブルのみ定義している。
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Required>;
  Update: Partial<Row>;
  Relationships: [];
};

export type ProfileRow = {
  user_id: string;
  full_name: string | null;
  age: number | null;
  location: string | null;
  desired_job_types: string[];
  desired_locations: string[];
  desired_salary_min: number | null;
  desired_salary_max: number | null;
  job_change_reason: string | null;
  priorities: string[];
  created_at: string;
  updated_at: string;
};

export type CareerHistoryRow = {
  id: string;
  user_id: string;
  kind: "work" | "education";
  organization: string;
  title: string | null;
  start_date: string | null; // YYYY-MM-DD
  end_date: string | null;
  is_current: boolean;
  description: string | null;
  achievements: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type SkillRow = {
  id: string;
  user_id: string;
  category: "skill" | "certification";
  name: string;
  level: number | null;
  years_of_experience: number | null;
  acquired_on: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type DocumentRow = {
  id: string;
  user_id: string;
  kind: "resume" | "cv" | "other";
  title: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  extraction_status: "pending" | "processing" | "done" | "failed";
  extraction_error: string | null;
  extracted_text: string | null;
  extracted_data: Json | null;
  ai_parse_status: "none" | "processing" | "done" | "failed";
  ai_parse_error: string | null;
  ai_parsed_at: string | null;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ActivityLogRow = {
  id: string;
  user_id: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  summary: string | null;
  metadata: Json | null;
  created_at: string;
};

export type AiMode = "career" | "job" | "company" | "document" | "interview" | "consult";

export type AiConversationRow = {
  id: string;
  user_id: string;
  mode: AiMode;
  title: string | null;
  application_id: string | null;
  summary: string | null;
  summarized_message_count: number;
  created_at: string;
  updated_at: string;
};

export type AiMessageRow = {
  id: string;
  user_id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  metadata: Json | null;
  created_at: string;
  updated_at: string;
};

export type AiAnalysisType = "career" | "job_posting" | "company" | "matching" | "interview" | "suggestion";

export type AiAnalysisRow = {
  id: string;
  user_id: string;
  analysis_type: AiAnalysisType;
  company_id: string | null;
  job_posting_id: string | null;
  application_id: string | null;
  conversation_id: string | null;
  title: string | null;
  summary: string | null;
  content: Json;
  score: number | null;
  model: string | null;
  user_rating: number | null;
  user_feedback: string | null;
  created_at: string;
  updated_at: string;
};

/** Phase 4：求人・企業管理 */
export type CompanyRow = {
  id: string;
  user_id: string;
  name: string;
  website_url: string | null;
  industry: string | null;
  headquarters: string | null;
  employee_count: string | null;
  overview: string | null;
  culture: string | null;
  source_urls: string[];
  created_at: string;
  updated_at: string;
};

export type JobPostingRow = {
  id: string;
  user_id: string;
  company_id: string | null;
  title: string;
  url: string | null;
  source: string | null;
  location: string | null;
  employment_type: string | null;
  remote_policy: string | null;
  salary_min: number | null;
  salary_max: number | null;
  description: string | null;
  required_skills: string[];
  preferred_skills: string[];
  fetched_at: string | null;
  raw_data: Json | null;
  created_at: string;
  updated_at: string;
};

export type ApplicationRow = {
  id: string;
  user_id: string;
  company_id: string;
  job_posting_id: string | null;
  status: ApplicationStatus;
  priority: number | null;
  match_score: number | null;
  applied_at: string | null;
  response_deadline: string | null;
  memo: string | null;
  created_at: string;
  updated_at: string;
};

export type InterviewStage = "casual" | "first" | "second" | "final" | "other";
export type InterviewFormat = "online" | "onsite" | "phone";

export type InterviewRow = {
  id: string;
  user_id: string;
  application_id: string;
  stage: InterviewStage;
  scheduled_at: string | null;
  format: InterviewFormat | null;
  location_or_url: string | null;
  questions: Json;
  answers: Json;
  reflection: string | null;
  result: "pending" | "passed" | "failed" | null;
  created_at: string;
  updated_at: string;
};

export type TaskRow = {
  id: string;
  user_id: string;
  application_id: string | null;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: 1 | 2 | 3 | null;
  source: "user" | "ai";
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DocType = "resume" | "cv" | "self_pr" | "motivation" | "interview_answer" | "other";

export type DocumentVersionRow = {
  id: string;
  user_id: string;
  group_id: string;
  document_id: string | null;
  application_id: string | null;
  doc_type: DocType;
  title: string | null;
  version: number;
  content: string;
  change_note: string | null;
  created_by: "user" | "ai";
  is_final: boolean;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, never>;
      career_histories: Table<CareerHistoryRow, "kind" | "organization">;
      skills: Table<SkillRow, "category" | "name">;
      documents: Table<
        DocumentRow,
        "kind" | "title" | "storage_path" | "file_name" | "mime_type" | "size_bytes"
      >;
      activity_logs: Table<ActivityLogRow, "action">;
      tasks: Table<TaskRow, "title">;
      ai_conversations: Table<AiConversationRow, never>;
      ai_messages: Table<AiMessageRow, "conversation_id" | "role" | "content">;
      ai_analysis: Table<AiAnalysisRow, "analysis_type">;
      companies: Table<CompanyRow, "name">;
      job_postings: Table<JobPostingRow, "title">;
      applications: Table<ApplicationRow, "company_id">;
      interviews: Table<InterviewRow, "application_id" | "stage">;
      document_versions: Table<DocumentVersionRow, "doc_type" | "content">;
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { ai_mode: AiMode; application_status: ApplicationStatus };
    CompositeTypes: { [_ in never]: never };
  };
};
