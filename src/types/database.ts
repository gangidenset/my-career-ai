/**
 * Supabase のテーブル型（supabase/migrations と対応）。
 * Supabaseプロジェクト接続後は `supabase gen types typescript` の生成結果に置き換え可能。
 * 現在は Phase 2 で使用するテーブルのみ定義している。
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
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
