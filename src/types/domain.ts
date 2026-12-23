import type { ApplicationStatus } from "@/lib/constants/application-status";

/**
 * 画面表示用のドメイン型。
 * DB（supabase/migrations）のテーブル定義と対応する。
 * Phase 2以降で Supabase の型生成（supabase gen types）に置き換える予定。
 */

export type Profile = {
  fullName: string | null;
  age: number | null;
  location: string | null;
  desiredJobTypes: string[];
  desiredLocations: string[];
  desiredSalaryMin: number | null; // 万円
  desiredSalaryMax: number | null; // 万円
  jobChangeReason: string | null;
  priorities: string[];
};

export type CareerHistory = {
  id: string;
  kind: "work" | "education";
  organization: string;
  title: string | null;
  startDate: string | null; // YYYY-MM
  endDate: string | null; // YYYY-MM
  isCurrent: boolean;
  description: string | null;
};

export type Skill = {
  id: string;
  category: "skill" | "certification";
  name: string;
  level: number | null; // 1-5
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
  extractionStatus: "pending" | "processing" | "done" | "failed";
  extractionError: string | null;
  aiParseStatus: "none" | "processing" | "done" | "failed";
  aiParseError: string | null;
  appliedAt: string | null;
};

/** プロフィール画面で扱うデータ一式 */
export type ProfileBundle = {
  profile: Profile;
  careers: CareerHistory[];
  skills: Skill[];
  documents: DocumentFile[];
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

/** AI転職エージェント（Phase 3） */
export type AgentMode = "career" | "job" | "company" | "document" | "interview" | "consult";

export type ConversationListItem = {
  id: string;
  mode: AgentMode;
  title: string | null;
  summary: string | null;
  updatedAt: string;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export type Conversation = ConversationListItem & {
  summarizedMessageCount: number;
  messages: ChatMessage[];
};
