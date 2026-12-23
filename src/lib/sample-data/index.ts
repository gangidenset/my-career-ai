/**
 * ==============================================================
 *  サンプルデータ（ダミーデータ）
 * ==============================================================
 * Phase 1 のUI確認専用の架空データです。実在の企業・人物とは関係ありません。
 * 実データ（Supabase）とは明確に区別するため、
 *  - このモジュール以外にダミーデータを置かない
 *  - サンプルデータを表示する画面には <SampleDataNotice /> を表示する
 * というルールで運用します。Phase 2以降、各画面を実データに順次置き換えます。
 */
import type {
  ActivityLog,
  ProfileBundle,
  AiSuggestion,
  Application,
  CareerHistory,
  Company,
  DocumentFile,
  JobPosting,
  Profile,
  Skill,
  Task,
} from "@/types/domain";

export const SAMPLE_PROFILE: Profile = {
  fullName: "山田 太郎（サンプル）",
  age: 32,
  location: "東京都",
  desiredJobTypes: ["Webエンジニア", "テックリード"],
  desiredLocations: ["東京都", "フルリモート"],
  desiredSalaryMin: 650,
  desiredSalaryMax: 800,
  jobChangeReason:
    "より大規模なプロダクト開発に携わり、技術選定や設計の裁量を持ちたい。",
  priorities: ["年収", "リモートワーク", "技術的な挑戦", "チームの雰囲気"],
};

export const SAMPLE_CAREER_HISTORIES: CareerHistory[] = [
  {
    id: "career-1",
    kind: "work",
    organization: "架空ソフトウェア株式会社",
    title: "Webエンジニア（リーダー）",
    startDate: "2020-04",
    endDate: null,
    isCurrent: true,
    description:
      "SaaSプロダクトのフロントエンド・バックエンド開発。4名チームのリーダーとして設計レビューと採用面接を担当。",
  },
  {
    id: "career-2",
    kind: "work",
    organization: "サンプル受託開発株式会社",
    title: "プログラマー",
    startDate: "2016-04",
    endDate: "2020-03",
    isCurrent: false,
    description: "業務システムの受託開発。要件定義から運用保守まで経験。",
  },
  {
    id: "edu-1",
    kind: "education",
    organization: "サンプル大学 工学部",
    title: "情報工学科 卒業",
    startDate: "2012-04",
    endDate: "2016-03",
    isCurrent: false,
    description: null,
  },
];

export const SAMPLE_SKILLS: Skill[] = [
  { id: "skill-1", category: "skill", name: "TypeScript", level: 4, years: 5 },
  { id: "skill-2", category: "skill", name: "React / Next.js", level: 4, years: 4 },
  { id: "skill-3", category: "skill", name: "PostgreSQL", level: 3, years: 6 },
  { id: "skill-4", category: "skill", name: "AWS", level: 3, years: 3 },
  { id: "skill-5", category: "skill", name: "チームマネジメント", level: 3, years: 2 },
  { id: "cert-1", category: "certification", name: "応用情報技術者試験", level: null, years: null },
  { id: "cert-2", category: "certification", name: "TOEIC 780点", level: null, years: null },
];

export const SAMPLE_DOCUMENTS: DocumentFile[] = [
  {
    id: "doc-1",
    kind: "cv",
    title: "職務経歴書（2026年12月版）",
    fileName: "shokumu_keirekisho_sample.pdf",
    mimeType: "application/pdf",
    sizeBytes: 245_000,
    uploadedAt: "2026-12-18T10:00:00+09:00",
    extractionStatus: "done",
    extractionError: null,
    aiParseStatus: "done",
    aiParseError: null,
    appliedAt: "2026-12-18T10:05:00+09:00",
  },
  {
    id: "doc-2",
    kind: "resume",
    title: "履歴書",
    fileName: "rirekisho_sample.docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    sizeBytes: 88_000,
    uploadedAt: "2026-12-15T21:30:00+09:00",
    extractionStatus: "done",
    extractionError: null,
    aiParseStatus: "none",
    aiParseError: null,
    appliedAt: null,
  },
];

const companies: Company[] = [
  {
    id: "company-1",
    name: "ブルーウェーブ・テクノロジーズ（架空）",
    industry: "HR Tech / SaaS",
    overview: "中小企業向けの人事労務SaaSを開発・提供する架空の企業。",
    website: null,
  },
  {
    id: "company-2",
    name: "ネイビーポート株式会社（架空）",
    industry: "物流 / DX",
    overview: "物流業界向けの配送最適化プラットフォームを提供する架空の企業。",
    website: null,
  },
  {
    id: "company-3",
    name: "スカイライン・ヘルスケア（架空）",
    industry: "ヘルスケア / Webサービス",
    overview: "オンライン診療予約サービスを運営する架空の企業。",
    website: null,
  },
  {
    id: "company-4",
    name: "株式会社ミナトデータ（架空）",
    industry: "データ分析 / コンサルティング",
    overview: "データ基盤構築を支援する架空の企業。",
    website: null,
  },
  {
    id: "company-5",
    name: "グリーンフィールド・ラボ（架空）",
    industry: "EdTech",
    overview: "社会人向けオンライン学習サービスを運営する架空の企業。",
    website: null,
  },
];

const postings: JobPosting[] = [
  {
    id: "posting-1",
    companyId: "company-1",
    title: "シニアフロントエンドエンジニア",
    location: "東京都渋谷区（リモート可）",
    salaryMin: 700,
    salaryMax: 900,
    employmentType: "正社員",
    remotePolicy: "週3日リモート",
    url: null,
    source: "手動登録（サンプル）",
    description: null,
    fetchedAt: null,
    requiredSkills: ["TypeScript", "React", "設計経験3年以上"],
    preferredSkills: ["Next.js", "チームリード経験"],
  },
  {
    id: "posting-2",
    companyId: "company-2",
    title: "バックエンドエンジニア（テックリード候補）",
    location: "東京都港区",
    salaryMin: 650,
    salaryMax: 850,
    employmentType: "正社員",
    remotePolicy: "フルリモート可",
    url: null,
    source: "手動登録（サンプル）",
    description: null,
    fetchedAt: null,
    requiredSkills: ["Webアプリ開発5年以上", "RDB設計"],
    preferredSkills: ["AWS", "Go"],
  },
  {
    id: "posting-3",
    companyId: "company-3",
    title: "Webアプリケーションエンジニア",
    location: "大阪府大阪市（リモート可）",
    salaryMin: 600,
    salaryMax: 750,
    employmentType: "正社員",
    remotePolicy: "フルリモート可",
    url: null,
    source: "手動登録（サンプル）",
    description: null,
    fetchedAt: null,
    requiredSkills: ["TypeScript", "Node.js"],
    preferredSkills: ["医療系サービスの開発経験"],
  },
  {
    id: "posting-4",
    companyId: "company-4",
    title: "データエンジニア",
    location: "東京都千代田区",
    salaryMin: 600,
    salaryMax: 800,
    employmentType: "正社員",
    remotePolicy: "週2日リモート",
    url: null,
    source: "手動登録（サンプル）",
    description: null,
    fetchedAt: null,
    requiredSkills: ["SQL", "Python"],
    preferredSkills: ["dbt", "BigQuery"],
  },
  {
    id: "posting-5",
    companyId: "company-5",
    title: "フルスタックエンジニア",
    location: "フルリモート",
    salaryMin: 550,
    salaryMax: 700,
    employmentType: "正社員",
    remotePolicy: "フルリモート",
    url: null,
    source: "手動登録（サンプル）",
    description: null,
    fetchedAt: null,
    requiredSkills: ["React", "Ruby on Rails"],
    preferredSkills: ["教育サービスへの関心"],
  },
];

function pick(id: string) {
  const posting = postings.find((p) => p.id === id)!;
  const company = companies.find((c) => c.id === posting.companyId)!;
  return { posting, company };
}

export const SAMPLE_APPLICATIONS: Application[] = [
  {
    id: "app-1",
    ...pick("posting-1"),
    status: "interview_2",
    matchScore: 86,
    priority: null,
    appliedAt: null,
    responseDeadline: null,
    nextEvent: { label: "二次面接", date: "2026-12-26T14:00:00+09:00" },
    memo: "一次面接では設計方針についての質問が多かった。",
    updatedAt: "2026-12-22T18:00:00+09:00",
  },
  {
    id: "app-2",
    ...pick("posting-2"),
    status: "screening",
    matchScore: 78,
    priority: null,
    appliedAt: null,
    responseDeadline: null,
    nextEvent: null,
    memo: "",
    updatedAt: "2026-12-20T09:30:00+09:00",
  },
  {
    id: "app-3",
    ...pick("posting-3"),
    status: "offered",
    matchScore: 72,
    priority: null,
    appliedAt: null,
    responseDeadline: null,
    nextEvent: { label: "内定回答期限", date: "2027-01-08T23:59:00+09:00" },
    memo: "提示年収 680万円。リモート条件は良い。",
    updatedAt: "2026-12-21T12:00:00+09:00",
  },
  {
    id: "app-4",
    ...pick("posting-4"),
    status: "preparing",
    matchScore: 64,
    priority: null,
    appliedAt: null,
    responseDeadline: null,
    nextEvent: null,
    memo: "志望動機を作成中。",
    updatedAt: "2026-12-19T22:10:00+09:00",
  },
  {
    id: "app-5",
    ...pick("posting-5"),
    status: "interested",
    matchScore: null,
    priority: null,
    appliedAt: null,
    responseDeadline: null,
    nextEvent: null,
    memo: "",
    updatedAt: "2026-12-17T08:00:00+09:00",
  },
];

/** サンプルデータの基準日（デモモードのホーム・活動管理で「今日」として扱う） */
export const SAMPLE_TODAY = "2026-12-23";

export const SAMPLE_TASKS: Task[] = [
  {
    id: "task-1",
    title: "二次面接の想定質問を確認する",
    description: null,
    dueDate: "2026-12-25",
    priority: 1,
    done: false,
    completedAt: null,
    source: "ai",
    applicationId: "app-1",
    relatedCompany: "ブルーウェーブ・テクノロジーズ（架空）",
  },
  {
    id: "task-2",
    title: "データエンジニア求人の志望動機を仕上げる",
    description: "応募前に第2版を見直して確定する",
    dueDate: "2026-12-23",
    priority: 2,
    done: false,
    completedAt: null,
    source: "user",
    applicationId: "app-4",
    relatedCompany: "株式会社ミナトデータ（架空）",
  },
  {
    id: "task-3",
    title: "職務経歴書の最新版をアップロードする",
    description: null,
    dueDate: null,
    priority: 3,
    done: true,
    completedAt: "2026-12-22T20:00:00+09:00",
    source: "user",
    applicationId: null,
    relatedCompany: null,
  },
];

export const SAMPLE_AI_SUGGESTIONS: AiSuggestion[] = [
  {
    id: "sug-1",
    priority: "high",
    title: "二次面接に向けて模擬面接を行いましょう",
    reason: "面接まで3日です。一次面接で多かった設計の質問を重点的に練習できます。",
    dueDate: "2026-12-25",
    relatedCompany: "ブルーウェーブ・テクノロジーズ（架空）",
    applicationId: "app-1",
  },
  {
    id: "sug-2",
    priority: "medium",
    title: "内定条件を他社と比較しましょう",
    reason: "回答期限は1月8日です。選考中の企業の想定年収と比較して判断材料を整理できます。",
    dueDate: "2027-01-05",
    relatedCompany: "スカイライン・ヘルスケア（架空）",
    applicationId: "app-3",
  },
  {
    id: "sug-3",
    priority: "low",
    title: "気になる求人の企業研究を進めましょう",
    reason: "応募前の企業が1社あります。経歴との適合度を確認してから応募を判断できます。",
    dueDate: null,
    relatedCompany: null,
    applicationId: null,
  },
];

export const SAMPLE_ACTIVITY_LOGS: ActivityLog[] = [
  {
    id: "log-1",
    type: "interview",
    summary: "一次面接の結果を記録（通過）",
    createdAt: "2026-12-22T18:00:00+09:00",
    companyName: "ブルーウェーブ・テクノロジーズ（架空）",
    href: "/jobs/app-1",
  },
  {
    id: "log-2",
    type: "application",
    summary: "選考ステータス：最終面接 → 内定",
    createdAt: "2026-12-21T12:00:00+09:00",
    companyName: "スカイライン・ヘルスケア（架空）",
    href: "/jobs/app-3",
  },
  {
    id: "log-3",
    type: "application",
    summary: "選考ステータス：応募準備中 → 書類選考中",
    createdAt: "2026-12-20T09:30:00+09:00",
    companyName: "ネイビーポート株式会社（架空）",
    href: "/jobs/app-2",
  },
  {
    id: "log-4",
    type: "document",
    summary: "職務経歴書（2026年12月版）をアップロード",
    createdAt: "2026-12-18T10:00:00+09:00",
    companyName: null,
    href: null,
  },
];

/** 活動レポート用のサンプル操作記録（action は activity_logs.action と同じ形式） */
export const SAMPLE_REPORT_LOGS: { action: string; createdAt: string; metadata: Record<string, string> | null }[] = [
  { action: "interview.recorded", createdAt: "2026-12-22T18:00:00+09:00", metadata: null },
  { action: "interview.reflected", createdAt: "2026-12-22T18:30:00+09:00", metadata: null },
  { action: "application.status_changed", createdAt: "2026-12-21T12:00:00+09:00", metadata: { from: "interview_final", to: "offered" } },
  { action: "application.status_changed", createdAt: "2026-12-20T09:30:00+09:00", metadata: { from: "preparing", to: "screening" } },
  { action: "draft.created", createdAt: "2026-12-19T21:00:00+09:00", metadata: null },
  { action: "draft.improved", createdAt: "2026-12-19T21:30:00+09:00", metadata: null },
  { action: "interview.questions_generated", createdAt: "2026-12-19T22:00:00+09:00", metadata: null },
  { action: "interview.mock_evaluated", createdAt: "2026-12-19T22:30:00+09:00", metadata: null },
  { action: "document.uploaded", createdAt: "2026-12-18T10:00:00+09:00", metadata: null },
  { action: "application.created", createdAt: "2026-12-17T08:00:00+09:00", metadata: null },
  { action: "agent.conversation_started", createdAt: "2026-12-17T08:30:00+09:00", metadata: null },
];

export function getSampleApplication(id: string): Application | undefined {
  return SAMPLE_APPLICATIONS.find((app) => app.id === id);
}

export const SAMPLE_PROFILE_BUNDLE: ProfileBundle = {
  profile: SAMPLE_PROFILE,
  careers: SAMPLE_CAREER_HISTORIES,
  skills: SAMPLE_SKILLS,
  documents: SAMPLE_DOCUMENTS,
};
