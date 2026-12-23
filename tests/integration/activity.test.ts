/**
 * 活動管理（Phase 6）の統合テスト。PostgreSQL（RLS・所有者チェック有効）+ PostgREST に対して実行する。
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/lib/auth";
import { clientFor, integrationConfigured } from "../support/integration-client";

const state = vi.hoisted(() => ({ auth: { mode: "demo" } as AuthContext }));
vi.mock("@/lib/auth", () => ({ getAuthContext: async () => state.auth }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/ai/config", () => ({ AI_MODEL: "claude-opus-5-6", createAnthropicClient: () => null, isAiConfigured: () => false }));

const jobs = await import("@/app/(app)/jobs/actions");
const activity = await import("@/app/(app)/activity/actions");
const { getActivityOverview, listActivityLogs, loadActivityOverview } = await import("@/lib/data/activity-overview");
const { buildChatInputs } = await import("@/lib/agent/chat-context");
const { computeActivityReport, periodRange } = await import("@/lib/activity/report");
const { buildSchedule } = await import("@/lib/activity/schedule");
const { tokyoDate, addDays } = await import("@/lib/activity/dates");

const USER_A = randomUUID();
const USER_B = randomUUID();
const a = clientFor(USER_A);
const b = clientFor(USER_B);
const pg = new Client({ connectionString: process.env.INTEGRATION_PG_URL });

function signInAs(user: typeof a, id: string) {
  state.auth = { mode: "authenticated", supabase: user.supabase, user: { id, email: null } };
}
function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.append(k, v);
  return fd;
}

const today = tokyoDate(new Date());
let applicationId = "";

describe.skipIf(!integrationConfigured)("活動管理（統合）", () => {
  beforeAll(async () => {
    await pg.connect();
    await pg.query("insert into auth.users (id) values ($1), ($2)", [USER_A, USER_B]);
    await pg.query("insert into profiles (user_id, full_name, age, desired_job_types) values ($1, '活動 三郎', 40, '{SRE}')", [USER_A]);
    signInAs(a, USER_A);
    const res = await jobs.createApplication({ ok: true }, form({ companyName: "活動株式会社", title: "SRE", status: "preparing" }));
    applicationId = res.ok ? res.data!.id : "";
    await jobs.addInterview({ ok: true }, form({ applicationId, stage: "first", scheduledAt: `${addDays(today, 2)}T10:00` }));
  });
  afterAll(async () => {
    await pg.end();
  });
  beforeEach(() => signInAs(a, USER_A));

  it("タスクの追加・編集・完了・未完了・削除。入力エラーは項目ごとに返す", async () => {
    const bad = await activity.createTask({ ok: true }, form({ title: "", dueDate: "2026-02-30", priority: "", applicationId: "", description: "" }));
    expect(bad).toMatchObject({ ok: false, fieldErrors: { title: expect.any(String), dueDate: expect.any(String) } });

    expect(
      await activity.createTask({ ok: true }, form({ title: "志望動機を仕上げる", dueDate: today, priority: "1", applicationId, description: "第2版を見直す" })),
    ).toMatchObject({ ok: true });
    expect(await activity.createTask({ ok: true }, form({ title: "期限切れのタスク", dueDate: addDays(today, -3), priority: "", applicationId: "", description: "" }))).toMatchObject({ ok: true });

    let { tasks } = await getActivityOverview(a.supabase);
    expect(tasks.map((t) => t.title)).toEqual(["期限切れのタスク", "志望動機を仕上げる"]);
    const target = tasks.find((t) => t.title === "志望動機を仕上げる")!;
    expect(target).toMatchObject({ relatedCompany: "活動株式会社", priority: 1, source: "user", done: false });

    expect(
      await activity.updateTask({ ok: true }, form({ id: target.id, title: "志望動機を確定する", dueDate: addDays(today, 1), priority: "2", applicationId, description: "" })),
    ).toMatchObject({ ok: true });
    expect(await activity.setTaskDone({ id: target.id, done: true })).toMatchObject({ ok: true });
    ({ tasks } = await getActivityOverview(a.supabase));
    expect(tasks.find((t) => t.id === target.id)).toMatchObject({ title: "志望動機を確定する", done: true, description: null });
    expect(await activity.setTaskDone({ id: target.id, done: false })).toMatchObject({ ok: true });
    expect(await activity.setTaskDone({ id: "not-uuid", done: true })).toMatchObject({ ok: false });

    const temp = await activity.createTask({ ok: true }, form({ title: "消すタスク", dueDate: "", priority: "", applicationId: "", description: "" }));
    expect(temp.ok).toBe(true);
    const { rows } = await pg.query("select id from tasks where title = '消すタスク'");
    expect(await activity.deleteTask(rows[0].id)).toMatchObject({ ok: true });
    expect(await activity.deleteTask(rows[0].id)).toMatchObject({ ok: false });
  });

  it("ホーム用のデータ：予定・最近の活動（会社名つき）", async () => {
    const overview = await getActivityOverview(a.supabase);
    const schedule = buildSchedule({ ...overview, days: 7 });
    expect(schedule.map((s) => s.kind)).toEqual(expect.arrayContaining(["task", "interview"]));
    expect(schedule.find((s) => s.kind === "interview")).toMatchObject({ companyName: "活動株式会社", title: "一次面接" });
    expect(overview.recent[0]).toMatchObject({ type: "task" });
    expect(overview.recent.find((r) => r.summary === "一次面接の予定を登録")).toMatchObject({ companyName: "活動株式会社", href: `/jobs/${applicationId}` });
    expect((await loadActivityOverview()).editable).toBe(true);
  });

  it("AIによる次の行動提案：プロンプト（氏名なし）→保存→タスクに追加（重複は不可）", async () => {
    const prompt = await activity.getSuggestionPrompt();
    const text = prompt.ok ? prompt.data!.prompt : "";
    for (const s of [`今日の日付：${today}`, "活動株式会社", "期限切れのタスク", "希望条件：登録済み", "一次面接"]) expect(text).toContain(s);
    expect(text).not.toContain("活動 三郎");

    expect(await activity.saveSuggestionAnswer("{}")).toMatchObject({ ok: false });
    const answer = {
      suggestions: [
        { priority: "high", title: "一次面接の想定質問を作る", reason: "2日後に面接", dueDate: addDays(today, 1), relatedCompany: "活動株式会社" },
        { priority: "low", title: "企業研究を進める", reason: "応募前", dueDate: null, relatedCompany: "存在しない社" },
      ],
    };
    expect(await activity.saveSuggestionAnswer(JSON.stringify(answer))).toMatchObject({ ok: true });
    const { suggestions } = await getActivityOverview(a.supabase);
    expect(suggestions?.items).toMatchObject([
      { title: "一次面接の想定質問を作る", applicationId, priority: "high" },
      { title: "企業研究を進める", applicationId: null },
    ]);

    expect(await activity.addSuggestionAsTask(suggestions!.items[0].id)).toMatchObject({ ok: true });
    expect(await activity.addSuggestionAsTask(suggestions!.items[0].id)).toMatchObject({ ok: false, error: "同じタスクが既にあります" });
    expect(await activity.addSuggestionAsTask(`${suggestions!.id}:9`)).toMatchObject({ ok: false });
    expect(await activity.addSuggestionAsTask("x:0")).toMatchObject({ ok: false });
    const { tasks } = await getActivityOverview(a.supabase);
    expect(tasks.find((t) => t.title === "一次面接の想定質問を作る")).toMatchObject({ source: "ai", priority: 1, applicationId, dueDate: addDays(today, 1) });
  });

  it("活動レポート：期間内の操作を集計", async () => {
    await jobs.updateApplicationStatus({ ok: true }, form({ id: applicationId, status: "applied", priority: "", responseDeadline: "" }));
    const range = periodRange("7", today);
    const logs = await listActivityLogs(a.supabase, range);
    const { tasks } = await getActivityOverview(a.supabase);
    const report = computeActivityReport({ logs, tasks, ...range });
    expect(report.totals).toMatchObject({ registered: 1, applied: 1, interviewsScheduled: 1, aiUses: 1, tasksCompleted: 0 });
    expect(report.totals.activities).toBe(logs.length);
    expect(report.daily.at(-1)).toMatchObject({ day: today, count: logs.length });
  });

  it("AIチャットの参照情報に未完了のタスクを含める", async () => {
    const { context } = await buildChatInputs(a.supabase, null, "今週やることは？");
    expect(context).toContain("未完了のタスク");
    expect(context).toContain("期限切れのタスク");
  });

  it("他のユーザーのタスク・提案は見えず、操作もできない", async () => {
    const { rows } = await pg.query("select id from tasks where user_id = $1 limit 1", [USER_A]);
    const { rows: sug } = await pg.query("select id from ai_analysis where user_id = $1 and analysis_type = 'suggestion'", [USER_A]);
    signInAs(b, USER_B);
    const overview = await getActivityOverview(b.supabase);
    expect(overview).toMatchObject({ tasks: [], applications: [], recent: [], suggestions: null });
    expect(await activity.setTaskDone({ id: rows[0].id, done: true })).toMatchObject({ ok: false });
    expect(await activity.deleteTask(rows[0].id)).toMatchObject({ ok: false });
    expect(await activity.updateTask({ ok: true }, form({ id: rows[0].id, title: "乗っ取り", dueDate: "", priority: "", applicationId: "", description: "" }))).toMatchObject({ ok: false });
    // 他人の応募先に紐づけたタスクは作れない
    expect(await activity.createTask({ ok: true }, form({ title: "x", dueDate: "", priority: "", applicationId, description: "" }))).toMatchObject({ ok: false });
    expect(await activity.addSuggestionAsTask(`${sug[0].id}:0`)).toMatchObject({ ok: false, error: "提案が見つかりません" });
  });

  it("デモモードでは書き込めず、サンプルを表示する", async () => {
    state.auth = { mode: "demo" };
    expect(await activity.createTask({ ok: true }, form({ title: "x", dueDate: "", priority: "", applicationId: "", description: "" }))).toMatchObject({ ok: false });
    expect(await activity.getSuggestionPrompt()).toMatchObject({ ok: false });
    const demo = await loadActivityOverview();
    expect(demo.editable).toBe(false);
    expect(demo.overview.tasks.length).toBeGreaterThan(0);
  });
});
