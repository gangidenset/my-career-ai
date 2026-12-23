import { addDays, tokyoDate } from "@/lib/activity/dates";
import { getStatusMeta } from "@/lib/constants/application-status";
import type { Application, Task } from "@/types/domain";

export type ScheduleKind = "interview" | "deadline" | "task";

export type ScheduleItem = {
  key: string;
  kind: ScheduleKind;
  /** 日本時間の日付（YYYY-MM-DD） */
  day: string;
  /** 時刻のある予定（面接・回答期限）は ISO 日時。タスクは null */
  at: string | null;
  title: string;
  companyName: string | null;
  href: string | null;
  done: boolean;
  overdue: boolean;
};

export type ScheduleInterview = {
  id: string;
  applicationId: string;
  stageLabel: string;
  scheduledAt: string | null;
  /** 省略時は面接対策ページ */
  href?: string;
};

/**
 * 面接・回答期限・タスクの期限を1つの予定表にまとめる（純粋関数）。
 * - 期間は today から days 日後まで（pastDays を指定すると過去も含む）
 * - 期限切れの未完了タスクは期間に関係なく含め、overdue にする
 * - 終了（辞退・不採用）した応募先の回答期限は含めない
 */
export function buildSchedule({
  applications,
  interviews,
  tasks,
  today,
  days,
  pastDays = 0,
}: {
  applications: Application[];
  interviews: ScheduleInterview[];
  tasks: Task[];
  today: string;
  days: number;
  pastDays?: number;
}): ScheduleItem[] {
  const from = addDays(today, -pastDays);
  const to = addDays(today, days);
  const inRange = (day: string) => day >= from && day <= to;
  const appMap = new Map(applications.map((a) => [a.id, a]));
  const items: ScheduleItem[] = [];

  for (const i of interviews) {
    if (!i.scheduledAt) continue;
    const day = tokyoDate(i.scheduledAt);
    const app = appMap.get(i.applicationId);
    if (!inRange(day) || !app) continue;
    items.push({
      key: `interview-${i.id}`,
      kind: "interview",
      day,
      at: i.scheduledAt,
      title: i.stageLabel,
      companyName: app.company.name,
      href: i.href ?? `/jobs/${app.id}/interviews/${i.id}`,
      done: day < today,
      overdue: false,
    });
  }
  for (const a of applications) {
    if (!a.responseDeadline || getStatusMeta(a.status).stage === "closed") continue;
    const day = tokyoDate(a.responseDeadline);
    if (!inRange(day)) continue;
    items.push({
      key: `deadline-${a.id}`,
      kind: "deadline",
      day,
      at: a.responseDeadline,
      title: a.status === "offered" ? "内定の回答期限" : "回答期限",
      companyName: a.company.name,
      href: `/jobs/${a.id}`,
      done: day < today,
      overdue: false,
    });
  }
  for (const t of tasks) {
    if (!t.dueDate) continue;
    const overdue = !t.done && t.dueDate < today;
    if (!overdue && !inRange(t.dueDate)) continue;
    items.push({
      key: `task-${t.id}`,
      kind: "task",
      day: t.dueDate,
      at: null,
      title: t.title,
      companyName: t.relatedCompany,
      href: t.applicationId ? `/jobs/${t.applicationId}` : null,
      done: t.done,
      overdue,
    });
  }
  const kindOrder: Record<ScheduleKind, number> = { interview: 0, deadline: 1, task: 2 };
  return items.sort((a, b) => a.day.localeCompare(b.day) || (a.at ?? "~").localeCompare(b.at ?? "~") || kindOrder[a.kind] - kindOrder[b.kind]);
}

/** 日付ごとにまとめる（並び順は保つ） */
export function groupByDay(items: ScheduleItem[]): { day: string; items: ScheduleItem[] }[] {
  const groups: { day: string; items: ScheduleItem[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.day === item.day) last.items.push(item);
    else groups.push({ day: item.day, items: [item] });
  }
  return groups;
}

/** デモ（サンプル）用：応募先の「次の予定」から面接予定を作る */
export function interviewsFromNextEvents(applications: Application[]): ScheduleInterview[] {
  return applications
    .filter((a) => a.nextEvent && a.nextEvent.label.includes("面接"))
    .map((a) => ({ id: `${a.id}-next`, applicationId: a.id, stageLabel: a.nextEvent!.label, scheduledAt: a.nextEvent!.date, href: `/jobs/${a.id}` }));
}
