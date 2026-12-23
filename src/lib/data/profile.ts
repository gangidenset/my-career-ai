import "server-only";

import type { AppSupabaseClient } from "@/lib/auth";
import { dateToYearMonth } from "@/lib/validation/profile";
import type { CareerHistoryRow, DocumentRow, ProfileRow, SkillRow } from "@/types/database";
import type {
  CareerHistory,
  DocumentFile,
  Profile,
  ProfileBundle,
  Skill,
} from "@/types/domain";

export class DataAccessError extends Error {}

export const EMPTY_PROFILE: Profile = {
  fullName: null,
  age: null,
  location: null,
  desiredJobTypes: [],
  desiredLocations: [],
  desiredSalaryMin: null,
  desiredSalaryMax: null,
  jobChangeReason: null,
  priorities: [],
};

export function toProfile(row: ProfileRow | null): Profile {
  if (!row) return EMPTY_PROFILE;
  return {
    fullName: row.full_name,
    age: row.age,
    location: row.location,
    desiredJobTypes: row.desired_job_types ?? [],
    desiredLocations: row.desired_locations ?? [],
    desiredSalaryMin: row.desired_salary_min,
    desiredSalaryMax: row.desired_salary_max,
    jobChangeReason: row.job_change_reason,
    priorities: row.priorities ?? [],
  };
}

export function toCareer(row: CareerHistoryRow): CareerHistory {
  return {
    id: row.id,
    kind: row.kind,
    organization: row.organization,
    title: row.title,
    startDate: dateToYearMonth(row.start_date),
    endDate: dateToYearMonth(row.end_date),
    isCurrent: row.is_current,
    description: row.description,
  };
}

export function toSkill(row: SkillRow): Skill {
  return {
    id: row.id,
    category: row.category,
    name: row.name,
    level: row.level,
    years: row.years_of_experience === null ? null : Number(row.years_of_experience),
  };
}

export function toDocument(row: DocumentRow): DocumentFile {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    uploadedAt: row.created_at,
    extractionStatus: row.extraction_status,
    extractionError: row.extraction_error,
    aiParseStatus: row.ai_parse_status,
    aiParseError: row.ai_parse_error,
    appliedAt: row.applied_at,
  };
}

/** 職歴は「在籍中→開始年月が新しい順」、学歴は後ろに並べる */
export function sortCareers(careers: CareerHistory[]): CareerHistory[] {
  return [...careers].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "work" ? -1 : 1;
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    return (b.startDate ?? "").localeCompare(a.startDate ?? "");
  });
}

const DOCUMENT_COLUMNS =
  "id, user_id, kind, title, storage_path, file_name, mime_type, size_bytes, extraction_status, extraction_error, extracted_text, extracted_data, ai_parse_status, ai_parse_error, ai_parsed_at, applied_at, created_at, updated_at" as const;

/** プロフィール画面のデータを取得（RLSにより本人のデータのみ） */
export async function getProfileBundle(supabase: AppSupabaseClient): Promise<ProfileBundle> {
  const [profile, careers, skills, documents] = await Promise.all([
    supabase.from("profiles").select("*").maybeSingle(),
    supabase.from("career_histories").select("*"),
    supabase.from("skills").select("*").order("created_at", { ascending: true }),
    supabase
      .from("documents")
      .select(DOCUMENT_COLUMNS)
      .order("created_at", { ascending: false }),
  ]);

  for (const result of [profile, careers, skills, documents]) {
    if (result.error) throw new DataAccessError(`profile bundle: ${result.error.code}`);
  }

  return {
    profile: toProfile(profile.data),
    careers: sortCareers((careers.data ?? []).map(toCareer)),
    skills: (skills.data ?? []).map(toSkill),
    documents: (documents.data ?? []).map(toDocument),
  };
}

export async function getDocumentRow(
  supabase: AppSupabaseClient,
  id: string,
): Promise<DocumentRow | null> {
  const { data, error } = await supabase
    .from("documents")
    .select(DOCUMENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new DataAccessError(`document: ${error.code}`);
  return data;
}
