import { addDays, tokyoDate } from "@/lib/activity/dates";
import { type ApplicationStatus, APPLICATION_STATUSES, hasApplied } from "@/lib/constants/application-status";
import type { Json } from "@/types/database";
import type { ActivityType, Task } from "@/types/domain";

/** 操作（activity_logs.action）を、表示・集計用の種類に分ける */
export function activityTypeOf(action: string): ActivityType {
  const [prefix] = action.split(".");
  if (AI_ACTIONS.has(action)) return "ai";
  switch (prefix) {
    case "interview":
      return "interview";
    case "document":
    case "draft":
      return "document";
    case "agent":
    case "suggestion":
      return "ai";
    case "profile":
    case "career":
    case "skill":
      return "profile";
    case "task":
      return "task";
    default:
      return "application";
  }
}

/** AIを使った操作（任意のAIの回答を保存したもの・AIとの相談） */
const AI_ACTIONS = new Set([
  "agent.career_analyzed",
  "agent.conversation_started",
  "application.analyzed",
  "company.researched",
  "document.analyzed",
  "suggestion.generated",
]);
const AI_ASSISTED = new Set([
  ...AI_ACTIONS,
  "interview.questions_generated",
  "interview.mock_evaluated",
  "interview.reflected",
  "draft.improved",
]);
const INTERVIEW_PREP = new Set(["interview.questions_generated", "interview.mock_evaluated", "interview.recorded", "interview.reflected"]);

export type ReportLog = { action: string; createdAt: string; metadata: Json | null; summary?: string | null };

export type ActivityReport = {
  from: string;
  to: string;
  totals: {
    activities: number;
    registered: number;
    applied: number;
    offers: number;
    interviewsScheduled: number;
    interviewPrep: number;
    documents: number;
    aiUses: number;
    tasksCompleted: number;
  };
  byType: Record<ActivityType, number>;
  daily: { day: string; count: number }[];
  activeDays: number;
};

const isStatus = (v: unknown): v is ApplicationStatus => APPLICATION_STATUSES.some((s) => s.value === v);

function statusChange(metadata: Json | null): { from: ApplicationStatus; to: ApplicationStatus } | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const { from, to } = metadata as Record<string, unknown>;
  return isStatus(from) && isStatus(to) ? { from, to } : null;
}

/** 期間（from〜to、日本時間の日付・両端を含む）の活動を集計する（純粋関数） */
export function computeActivityReport({ logs, tasks, from, to }: { logs: ReportLog[]; tasks: Task[]; from: string; to: string }): ActivityReport {
  const inPeriod = logs.filter((l) => {
    const day = tokyoDate(l.createdAt);
    return day >= from && day <= to;
  });
  const byType: Record<ActivityType, number> = { application: 0, interview: 0, document: 0, ai: 0, profile: 0, task: 0 };
  const perDay = new Map<string, number>();
  const totals = { activities: inPeriod.length, registered: 0, applied: 0, offers: 0, interviewsScheduled: 0, interviewPrep: 0, documents: 0, aiUses: 0, tasksCompleted: 0 };

  for (const log of inPeriod) {
    byType[activityTypeOf(log.action)] += 1;
    const day = tokyoDate(log.createdAt);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    if (log.action === "application.created") totals.registered += 1;
    if (log.action === "application.status_changed") {
      const change = statusChange(log.metadata);
      if (change && hasApplied(change.to) && !hasApplied(change.from)) totals.applied += 1;
      if (change && change.to === "offered" && change.from !== "offered") totals.offers += 1;
    }
    if (log.action === "interview.scheduled") totals.interviewsScheduled += 1;
    if (INTERVIEW_PREP.has(log.action)) totals.interviewPrep += 1;
    if (log.action.startsWith("draft.") || log.action === "document.uploaded") totals.documents += 1;
    if (AI_ASSISTED.has(log.action)) totals.aiUses += 1;
  }
  totals.tasksCompleted = tasks.filter((t) => t.completedAt && tokyoDate(t.completedAt) >= from && tokyoDate(t.completedAt) <= to).length;

  const daily: { day: string; count: number }[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) daily.push({ day, count: perDay.get(day) ?? 0 });
  return { from, to, totals, byType, daily, activeDays: daily.filter((d) => d.count > 0).length };
}

export const REPORT_PERIODS = [
  { value: "7", label: "1週間", days: 7 },
  { value: "30", label: "1か月", days: 30 },
  { value: "90", label: "3か月", days: 90 },
] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number]["value"];

export function parseReportPeriod(value: unknown): ReportPeriod {
  return REPORT_PERIODS.some((p) => p.value === value) ? (value as ReportPeriod) : "7";
}

/** 期間の初日・最終日（today を含む直近 n 日） */
export function periodRange(period: ReportPeriod, today: string): { from: string; to: string } {
  const days = REPORT_PERIODS.find((p) => p.value === period)!.days;
  return { from: addDays(today, -(days - 1)), to: today };
}

export const TOTAL_LABELS: { key: keyof ActivityReport["totals"]; label: string }[] = [
  { key: "activities", label: "活動の記録" },
  { key: "registered", label: "求人を登録" },
  { key: "applied", label: "応募" },
  { key: "interviewsScheduled", label: "面接の予定登録" },
  { key: "interviewPrep", label: "面接対策・記録" },
  { key: "documents", label: "書類の作成・更新" },
  { key: "aiUses", label: "AIの活用" },
  { key: "tasksCompleted", label: "完了したタスク" },
  { key: "offers", label: "内定" },
];

/** レポートをテキストにする（コピーしてメモやAIへの相談に使う）。個人の連絡先などは含まない */
export function formatReportText({
  report,
  periodLabel,
  pipeline,
  upcoming,
  openTasks,
}: {
  report: ActivityReport;
  periodLabel: string;
  pipeline: { label: string; count: number }[];
  upcoming: { day: string; title: string; companyName: string | null }[];
  openTasks: number;
}): string {
  const lines = [
    `# 転職活動レポート（${periodLabel}：${report.from}〜${report.to}）`,
    "",
    "## 期間中の活動",
    ...TOTAL_LABELS.map(({ key, label }) => `- ${label}：${report.totals[key]}件`),
    `- 活動した日数：${report.activeDays}日`,
    "",
    "## 現在の選考状況",
    ...pipeline.map((p) => `- ${p.label}：${p.count}件`),
    `- 未完了のタスク：${openTasks}件`,
  ];
  if (upcoming.length > 0) {
    lines.push("", "## 今後の予定");
    for (const u of upcoming) lines.push(`- ${u.day} ${u.companyName ? `${u.companyName}：` : ""}${u.title}`);
  }
  return lines.join("\n");
}
