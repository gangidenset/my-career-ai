import { describe, expect, it } from "vitest";
import { parsePastedJson } from "@/lib/ai/prompt-export";
import { readStoredSuggestions, suggestionsAnswerSchema } from "@/lib/activity/ai-schemas";
import { addDays, daysBetween, relativeDayLabel, tokyoDate } from "@/lib/activity/dates";
import { buildSuggestionPrompt, formatReadiness, formatTasksContext } from "@/lib/activity/prompts";
import { activityTypeOf, computeActivityReport, formatReportText, parseReportPeriod, periodRange } from "@/lib/activity/report";
import { buildSchedule, groupByDay } from "@/lib/activity/schedule";
import { pickTodayTasks, sortTasks } from "@/lib/activity/tasks";
import { SAMPLE_APPLICATIONS } from "@/lib/sample-data";
import { taskInputSchema } from "@/lib/validation/tasks";
import type { Application, Task } from "@/types/domain";

const task = (over: Partial<Task>): Task => ({
  id: crypto.randomUUID(),
  title: "タスク",
  description: null,
  dueDate: null,
  priority: null,
  done: false,
  completedAt: null,
  source: "user",
  applicationId: null,
  relatedCompany: null,
  ...over,
});

describe("日付（日本時間）", () => {
  it("UTCの夜は日本時間の翌日", () => {
    expect(tokyoDate("2026-12-23T15:30:00Z")).toBe("2026-12-24");
    expect(tokyoDate(new Date("2026-12-23T14:59:00Z"))).toBe("2026-12-23");
  });
  it("日付の計算と相対表示", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-12-23", "2027-01-08")).toBe(16);
    expect(relativeDayLabel("2026-12-23", "2026-12-23")).toBe("今日");
    expect(relativeDayLabel("2026-12-24", "2026-12-23")).toBe("明日");
    expect(relativeDayLabel("2026-12-20", "2026-12-23")).toBe("3日超過");
  });
});

describe("タスク", () => {
  const today = "2026-12-23";
  it("並び：未完了→完了、期限が近い順（期限なしは後）、優先度順", () => {
    const tasks = [
      task({ title: "期限なし高", priority: 1 }),
      task({ title: "完了", done: true, completedAt: "2026-12-22T00:00:00Z", dueDate: "2026-12-01" }),
      task({ title: "明日・低", dueDate: "2026-12-24", priority: 3 }),
      task({ title: "明日・高", dueDate: "2026-12-24", priority: 1 }),
      task({ title: "期限切れ", dueDate: "2026-12-20" }),
    ];
    expect(sortTasks(tasks).map((t) => t.title)).toEqual(["期限切れ", "明日・高", "明日・低", "期限なし高", "完了"]);
  });
  it("今日のタスク：期限が今日まで＋今日完了。なければ近日のタスク", () => {
    const due = [task({ title: "今日", dueDate: today }), task({ title: "超過", dueDate: "2026-12-01" }), task({ title: "来週", dueDate: "2026-12-30" })];
    const doneToday = task({ title: "今日完了", done: true, completedAt: "2026-12-23T01:00:00Z" });
    const doneBefore = task({ title: "昨日完了", done: true, completedAt: "2026-12-22T01:00:00Z" });
    const picked = pickTodayTasks([...due, doneToday, doneBefore], today);
    expect(picked.mode).toBe("today");
    expect(picked.tasks.map((t) => t.title)).toEqual(["超過", "今日", "今日完了"]);
    const upcoming = pickTodayTasks([task({ title: "来週", dueDate: "2026-12-30" }), task({ title: "期限なし" })], today);
    expect(upcoming).toMatchObject({ mode: "upcoming", tasks: [{ title: "来週" }, { title: "期限なし" }] });
    expect(pickTodayTasks([], today).tasks).toEqual([]);
  });
  it("入力検証", () => {
    expect(taskInputSchema.parse({ title: " 書類 ", description: "", dueDate: "", priority: "", applicationId: "" })).toEqual({
      title: "書類",
      description: null,
      dueDate: null,
      priority: null,
      applicationId: null,
    });
    expect(taskInputSchema.parse({ title: "a", description: "", dueDate: "2026-12-31", priority: "1", applicationId: "" })).toMatchObject({ dueDate: "2026-12-31", priority: 1 });
    for (const bad of [{ title: "" }, { title: "a", dueDate: "2026-02-30" }, { title: "a", dueDate: "明日" }, { title: "a", priority: "5" }, { title: "a", applicationId: "x" }, { title: "x".repeat(201) }]) {
      expect(taskInputSchema.safeParse({ description: "", dueDate: "", priority: "", applicationId: "", ...bad }).success).toBe(false);
    }
  });
});

describe("スケジュール", () => {
  const today = "2026-12-23";
  const apps: Application[] = [
    { ...SAMPLE_APPLICATIONS[0], id: "a1", status: "interview_2", responseDeadline: null },
    { ...SAMPLE_APPLICATIONS[2], id: "a2", status: "offered", responseDeadline: "2026-12-28T14:59:00Z" },
    { ...SAMPLE_APPLICATIONS[1], id: "a3", status: "rejected", responseDeadline: "2026-12-25T00:00:00Z" },
  ];
  const interviews = [
    { id: "i1", applicationId: "a1", stageLabel: "二次面接", scheduledAt: "2026-12-26T05:00:00Z" },
    { id: "i2", applicationId: "a1", stageLabel: "最終面接", scheduledAt: null },
    { id: "i3", applicationId: "a1", stageLabel: "一次面接", scheduledAt: "2026-12-10T05:00:00Z" },
    { id: "i4", applicationId: "gone", stageLabel: "一次面接", scheduledAt: "2026-12-24T05:00:00Z" },
  ];
  const tasks = [
    task({ id: "t1", title: "超過タスク", dueDate: "2026-11-01" }),
    task({ id: "t2", title: "今日のタスク", dueDate: today, applicationId: "a1", relatedCompany: "A社" }),
    task({ id: "t3", title: "遠いタスク", dueDate: "2027-03-01" }),
    task({ id: "t4", title: "完了済み超過", dueDate: "2026-11-01", done: true }),
  ];
  it("面接・回答期限・タスクをまとめ、期間外・終了した応募先・日時未定を除く", () => {
    const items = buildSchedule({ applications: apps, interviews, tasks, today, days: 7 });
    expect(items.map((i) => i.key)).toEqual(["task-t1", "task-t2", "interview-i1", "deadline-a2"]);
    expect(items[0]).toMatchObject({ overdue: true, day: "2026-11-01" });
    expect(items[2]).toMatchObject({ title: "二次面接", href: "/jobs/a1/interviews/i1", day: "2026-12-26" });
    expect(items[3]).toMatchObject({ title: "内定の回答期限", day: "2026-12-28" });
    expect(items[1].href).toBe("/jobs/a1");
  });
  it("過去を含めると実施済みの面接も出る。日付ごとにまとめる", () => {
    const items = buildSchedule({ applications: apps, interviews, tasks, today, days: 7, pastDays: 30 });
    expect(items.find((i) => i.key === "interview-i3")).toMatchObject({ done: true });
    const groups = groupByDay(items);
    expect(groups.map((g) => g.day)).toEqual([...new Set(items.map((i) => i.day))]);
  });
});

describe("活動レポート", () => {
  const logs = [
    { action: "application.created", createdAt: "2026-12-20T01:00:00Z", metadata: null },
    { action: "application.status_changed", createdAt: "2026-12-21T01:00:00Z", metadata: { from: "preparing", to: "applied" } },
    { action: "application.status_changed", createdAt: "2026-12-21T02:00:00Z", metadata: { from: "applied", to: "screening" } },
    { action: "application.status_changed", createdAt: "2026-12-22T02:00:00Z", metadata: { from: "interview_final", to: "offered" } },
    { action: "interview.scheduled", createdAt: "2026-12-22T03:00:00Z", metadata: null },
    { action: "interview.mock_evaluated", createdAt: "2026-12-22T04:00:00Z", metadata: null },
    { action: "draft.improved", createdAt: "2026-12-22T05:00:00Z", metadata: null },
    { action: "task.completed", createdAt: "2026-12-23T05:00:00Z", metadata: null },
    { action: "application.created", createdAt: "2026-12-01T01:00:00Z", metadata: null }, // 期間外
    { action: "application.status_changed", createdAt: "2026-12-21T03:00:00Z", metadata: { from: "x", to: "applied" } }, // 壊れた記録
  ];
  it("期間内の件数を種類別・日別に集計する", () => {
    const report = computeActivityReport({
      logs,
      tasks: [task({ done: true, completedAt: "2026-12-23T05:00:00Z" }), task({ done: true, completedAt: "2026-11-01T00:00:00Z" })],
      ...periodRange("7", "2026-12-23"),
    });
    expect(report.from).toBe("2026-12-17");
    expect(report.totals).toEqual({
      activities: 9,
      registered: 1,
      applied: 1,
      offers: 1,
      interviewsScheduled: 1,
      interviewPrep: 1,
      documents: 1,
      aiUses: 2,
      tasksCompleted: 1,
    });
    expect(report.daily).toHaveLength(7);
    expect(report.activeDays).toBe(4);
    expect(report.byType).toMatchObject({ application: 5, interview: 2, document: 1, task: 1, ai: 0 });
    const text = formatReportText({ report, periodLabel: "1週間", pipeline: [{ label: "選考中", count: 2 }], upcoming: [{ day: "2026-12-26", title: "二次面接", companyName: "A社" }], openTasks: 3 });
    expect(text).toContain("# 転職活動レポート（1週間：2026-12-17〜2026-12-23）");
    expect(text).toContain("- 応募：1件");
    expect(text).toContain("- 2026-12-26 A社：二次面接");
  });
  it("操作の種類と期間の指定", () => {
    expect(activityTypeOf("company.researched")).toBe("ai");
    expect(activityTypeOf("draft.finalized")).toBe("document");
    expect(activityTypeOf("skill.created")).toBe("profile");
    expect(activityTypeOf("application.deleted")).toBe("application");
    expect(parseReportPeriod("30")).toBe("30");
    expect(parseReportPeriod("365")).toBe("7");
    expect(parseReportPeriod(undefined)).toBe("7");
  });
});

describe("AIによる次の行動提案", () => {
  it("プロンプト：日付・応募先・タスク・準備状況を含め、外部操作を代行しない指示。連絡先は伏せる", () => {
    const prompt = buildSuggestionPrompt({
      today: "2026-12-23",
      applications: "- A社／SRE｜二次面接",
      tasks: formatTasksContext([task({ title: "A社に電話 090-1234-5678", dueDate: "2026-12-24", priority: 1 })], "2026-12-23"),
      schedule: "- 2026-12-26（3日後）A社：二次面接",
      recentActivity: "",
      readiness: formatReadiness({ profileFilled: true, desiredConditions: false, careers: 2, skills: 5, documents: 1, careerAnalysisDate: null, drafts: 1, finalizedDrafts: 0 }),
      interviewNotes: "",
    });
    for (const s of ["今日の日付：2026-12-23", "<applications>", "期限 2026-12-24（明日）｜優先度高", "希望条件：未登録", "キャリア分析：未実施", "代わりに行うような提案はせず", '"suggestions"']) {
      expect(prompt).toContain(s);
    }
    expect(prompt).not.toContain("090-1234-5678");
    expect(prompt).toContain("<recent_activity>\n（なし）");
  });
  it("回答の検証と保存形式の読み込み", () => {
    const answer = { suggestions: [{ priority: "high", title: "模擬面接をする", reason: "3日後", dueDate: "2026-12-25", relatedCompany: "A社" }] };
    expect(parsePastedJson(suggestionsAnswerSchema, JSON.stringify(answer)).ok).toBe(true);
    expect(parsePastedJson(suggestionsAnswerSchema, JSON.stringify({ suggestions: [] })).ok).toBe(false);
    expect(parsePastedJson(suggestionsAnswerSchema, JSON.stringify({ suggestions: [{ ...answer.suggestions[0], priority: "urgent" }] })).ok).toBe(false);
    expect(parsePastedJson(suggestionsAnswerSchema, JSON.stringify({ suggestions: [{ ...answer.suggestions[0], dueDate: "来週" }] })).ok).toBe(false);
    const stored = { version: 1, model: "external", basedOn: "2026-12-23", items: [{ ...answer.suggestions[0], applicationId: null }] };
    expect(readStoredSuggestions(stored)?.items[0].title).toBe("模擬面接をする");
    expect(readStoredSuggestions({ ...stored, version: 2 })).toBeNull();
  });
});
