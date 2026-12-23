import { tokyoDate } from "@/lib/activity/dates";
import type { Task } from "@/types/domain";

const order = (v: number | string | null, empty: number | string) => v ?? empty;

/** タスクの並び：未完了→完了、期限が近い順（期限なしは後）、優先度が高い順 */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.done && b.done) return (b.completedAt ?? "").localeCompare(a.completedAt ?? "");
    const due = String(order(a.dueDate, "9999")).localeCompare(String(order(b.dueDate, "9999")));
    if (due !== 0) return due;
    return Number(order(a.priority, 9)) - Number(order(b.priority, 9));
  });
}

export function isOverdue(task: Task, today: string): boolean {
  return !task.done && task.dueDate !== null && task.dueDate < today;
}

/**
 * ホームの「今日のタスク」。
 * 期限が今日まで（超過を含む）の未完了タスクと、今日完了したタスク。
 * 該当がなければ、近日の未完了タスクを最大3件（upcoming）。
 */
export function pickTodayTasks(tasks: Task[], today: string): { mode: "today" | "upcoming"; tasks: Task[] } {
  const doneToday = tasks.filter((t) => t.done && t.completedAt && tokyoDate(t.completedAt) === today);
  const due = tasks.filter((t) => !t.done && t.dueDate !== null && t.dueDate <= today);
  if (due.length > 0) return { mode: "today", tasks: [...sortTasks(due), ...doneToday] };
  const upcoming = sortTasks(tasks.filter((t) => !t.done)).slice(0, 3);
  return { mode: upcoming.length > 0 || doneToday.length === 0 ? "upcoming" : "today", tasks: [...upcoming, ...doneToday] };
}

export const TASK_PRIORITIES = [
  { value: 1, label: "高" },
  { value: 2, label: "中" },
  { value: 3, label: "低" },
] as const;

export function taskPriorityLabel(priority: Task["priority"]): string | null {
  return TASK_PRIORITIES.find((p) => p.value === priority)?.label ?? null;
}
