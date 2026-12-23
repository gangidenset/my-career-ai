import type { ApplicationStatus } from "@/lib/constants/application-status";

/**
 * 画面表示用のドメイン型。
 * DB（supabase/migrations）のテーブル定義と対応する。
 * Phase 2以降で Supabase の型生成（supabase gen types）に置き換える予定。
 */

export type Profile = {
  fullName: string;
  age: number | null;
  location: string;
  desiredJobTypes: string[];
  desiredLocations: string[];
  desiredSalaryMin: number | null; // 万円
  desiredSalaryMax: number | null; // 万円
  jobChangeReason: string;
  priorities: string[];
};

export type CareerHistory = {
  id: string;
  kind: "work" | "education";
  organization: string;
  title: string;
  startDate: string; // YYYY-MM
  endDate: string | null; // null = 現在
  description: string;
};

export type Skill = {
  id: string;
  category: "skill" | "certification";
  name: string;
  level: 1 | 2 | 3 | 4 | 5 | null;
  years: number | null;
};

export type DocumentFile = {
  id: string;
  kind: "resume" | "cv" | "other";
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string; // ISO
};

export type Company = {
  id: string;
  name: string;
  industry: string;
  overview: string;
  website: string | null;
};

export type JobPosting = {
  id: string;
  companyId: string;
  title: string;
  location: string;
  salaryMin: number | null; // 万円
  salaryMax: number | null; // 万円
  employmentType: string;
  remotePolicy: string;
  url: string | null;
  source: string;
  requiredSkills: string[];
  preferredSkills: string[];
};

export type Application = {
  id: string;
  company: Company;
  posting: JobPosting;
  status: ApplicationStatus;
  matchScore: number | null; // 0-100（Phase 4でAIが算出）
  nextEvent: { label: string; date: string } | null;
  memo: string;
  updatedAt: string;
};

export type Task = {
  id: string;
  title: string;
  dueDate: string | null;
  done: boolean;
  relatedCompany: string | null;
};

export type ActivityLog = {
  id: string;
  summary: string;
  createdAt: string;
  type: "application" | "interview" | "document" | "ai" | "profile";
};

export type AiSuggestion = {
  id: string;
  priority: "high" | "medium" | "low";
  title: string;
  reason: string;
};
