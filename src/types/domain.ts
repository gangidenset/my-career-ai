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
  industry: string | null;
  overview: string | null;
  website: string | null;
};

export type JobPosting = {
  id: string;
  companyId: string | null;
  title: string;
  location: string | null;
  salaryMin: number | null; // 万円
  salaryMax: number | null; // 万円
  employmentType: string | null;
  remotePolicy: string | null;
  url: string | null;
  source: string | null;
  requiredSkills: string[];
  preferredSkills: string[];
  description: string | null;
  fetchedAt: string | null; // 情報取得日時
};

/** 応募先（企業 + 求人 + 選考状況） */
export type Application = {
  id: string;
  company: Company;
  posting: JobPosting | null;
  status: ApplicationStatus;
  priority: number | null; // 1-5（本人が設定）
  matchScore: number | null; // 0-100（AIの求人分析で算出）
  appliedAt: string | null;
  responseDeadline: string | null;
  nextEvent: { label: string; date: string } | null;
  memo: string;
  updatedAt: string;
};

export type InterviewSchedule = {
  id: string;
  stage: "casual" | "first" | "second" | "final" | "other";
  scheduledAt: string | null;
  format: "online" | "onsite" | "phone" | null;
  locationOrUrl: string | null;
};

/** タスク（Phase 6）。priority は 1=高・2=中・3=低 */
export type Task = {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null; // YYYY-MM-DD
  priority: 1 | 2 | 3 | null;
  done: boolean;
  completedAt: string | null;
  source: "user" | "ai";
  applicationId: string | null;
  relatedCompany: string | null;
};

export type ActivityType = "application" | "interview" | "document" | "ai" | "profile" | "task";

export type ActivityLog = {
  id: string;
  summary: string;
  createdAt: string;
  type: ActivityType;
  /** 応募先に関する操作なら会社名とリンク */
  companyName: string | null;
  href: string | null;
};

export type AiSuggestion = {
  id: string;
  priority: "high" | "medium" | "low";
  title: string;
  reason: string;
  dueDate: string | null; // YYYY-MM-DD
  relatedCompany: string | null;
  applicationId: string | null;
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
