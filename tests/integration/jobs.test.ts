/**
 * 求人・企業管理（Phase 4）の統合テスト。
 * 実際の PostgreSQL（RLS・所有者チェック有効）+ PostgREST に対して Server Action を実行する。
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

const actions = await import("@/app/(app)/jobs/actions");
const { getApplicationDetail, listApplications } = await import("@/lib/data/jobs");
const { buildChatInputs } = await import("@/lib/agent/chat-context");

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
async function create(values: Record<string, string>) {
  const res = await actions.createApplication({ ok: true }, form(values));
  if (!res.ok || !res.data) throw new Error(`create failed: ${JSON.stringify(res)}`);
  return res.data.id;
}

const ANALYSIS = {
  summary: "設計経験が活きる求人です",
  matchScore: 82,
  requiredSkills: [{ skill: "Go", status: "満たしている", evidence: "職歴に5年" }],
  preferredSkills: [],
  salaryAndBenefits: { assessment: "希望と同水準", comparedToDesired: "希望下限を上回る" },
  pros: ["裁量が大きい"],
  cons: ["オンコールあり"],
  priority: { level: 4, reason: "条件が合う" },
  questionsToAsk: ["チーム構成"],
  nextActions: ["職務経歴書を調整"],
};
const RESEARCH = {
  overview: "クラウド会計のSaaS企業",
  industry: "SaaS",
  business: "会計ソフトの開発",
  services: ["会計クラウド"],
  culture: "リモート中心",
  consistencyWithPosting: "求人の内容と事業は一致",
  analysis: "成長中",
  sources: [
    { title: "公式", url: "https://corp.example" },
    { title: "悪意", url: "javascript:alert(1)" },
  ],
  caveats: "公開情報のみ",
};

describe.skipIf(!integrationConfigured)("求人・企業管理（統合）", () => {
  beforeAll(async () => {
    await pg.connect();
    await pg.query("insert into auth.users (id) values ($1), ($2)", [USER_A, USER_B]);
    await pg.query("insert into profiles (user_id, full_name, age) values ($1, '求人 太郎', 35)", [USER_A]);
  });
  afterAll(async () => {
    await pg.end();
  });
  beforeEach(() => signInAs(a, USER_A));

  it("手動登録：企業・求人・選考状況を作成し、履歴に残す。同名企業は再利用する", async () => {
    const id = await create({ companyName: "株式会社テスト", title: "バックエンド", url: "https://jobs.example/1", requiredSkills: "Go、AWS", salaryMin: "600", salaryMax: "800" });
    const detail = await getApplicationDetail(a.supabase, id);
    expect(detail).toMatchObject({
      status: "interested",
      company: { name: "株式会社テスト" },
      posting: { title: "バックエンド", source: "jobs.example", requiredSkills: ["Go", "AWS"], salaryMin: 600 },
    });
    expect(detail?.history.map((h) => h.summary)).toEqual(["株式会社テストを登録（気になる求人）"]);

    const second = await create({ companyName: "株式会社テスト", title: "SRE", status: "applied" });
    const apps = await listApplications(a.supabase);
    expect(new Set(apps.map((x) => x.company.id)).size).toBe(1);
    expect(apps.find((x) => x.id === second)?.appliedAt).not.toBeNull();
    expect(apps.find((x) => x.id === second)?.posting?.source).toBe("手動登録");
  });

  it("入力エラーは項目ごとに返し、何も保存しない", async () => {
    const before = (await listApplications(a.supabase)).length;
    const res = await actions.createApplication({ ok: true }, form({ companyName: "", title: "x", url: "javascript:alert(1)" }));
    expect(res.ok).toBe(false);
    expect(!res.ok && Object.keys(res.fieldErrors ?? {})).toEqual(expect.arrayContaining(["companyName", "url"]));
    expect((await listApplications(a.supabase)).length).toBe(before);
  });

  it("ステータス・優先度・回答期限の更新。変更は履歴に残り、応募日は最初の1回だけ記録", async () => {
    const id = await create({ companyName: "ステータス株式会社", title: "PM" });
    const update = (status: string, extra: Record<string, string> = {}) =>
      actions.updateApplicationStatus({ ok: true }, form({ id, status, priority: "", responseDeadline: "", ...extra }));

    expect(await update("applied", { priority: "5", responseDeadline: "2030-01-10T18:00" })).toMatchObject({ ok: true });
    let d = await getApplicationDetail(a.supabase, id);
    expect(d).toMatchObject({ status: "applied", priority: 5, responseDeadline: "2030-01-10T09:00:00+00:00" });
    expect(d?.nextEvent).toEqual({ label: "回答期限", date: "2030-01-10T09:00:00+00:00" });
    const appliedAt = d?.appliedAt;
    expect(appliedAt).not.toBeNull();

    expect(await update("interview_1")).toMatchObject({ ok: true });
    d = await getApplicationDetail(a.supabase, id);
    expect(d?.appliedAt).toBe(appliedAt);
    expect(d?.history.map((h) => h.summary)).toContain("選考ステータス：応募済み → 一次面接");
    expect(await update("unknown")).toMatchObject({ ok: false });
  });

  it("面接予定の追加・削除（次の予定に反映）", async () => {
    const id = await create({ companyName: "面接株式会社", title: "SRE" });
    expect(await actions.addInterview({ ok: true }, form({ applicationId: id, stage: "first", scheduledAt: "2030-02-01T10:00", format: "online", locationOrUrl: "https://meet.example/x" }))).toMatchObject({ ok: true });
    expect(await actions.addInterview({ ok: true }, form({ applicationId: id, stage: "first", scheduledAt: "来週" }))).toMatchObject({ ok: false });
    const d = await getApplicationDetail(a.supabase, id);
    expect(d?.interviews).toHaveLength(1);
    expect(d?.nextEvent).toEqual({ label: "一次面接", date: "2030-02-01T01:00:00+00:00" });

    expect(await actions.deleteInterview(d!.interviews[0].id)).toMatchObject({ ok: true });
    expect((await getApplicationDetail(a.supabase, id))?.interviews).toHaveLength(0);
  });

  it("メモ・求人情報の編集", async () => {
    const id = await create({ companyName: "編集株式会社", title: "旧タイトル" });
    expect(await actions.saveApplicationMemo({ ok: true }, form({ id, memo: "カジュアル面談の印象が良い" }))).toMatchObject({ ok: true });
    expect(await actions.updatePosting({ ok: true }, form({ id, companyName: "編集株式会社", title: "新タイトル", location: "大阪府", websiteUrl: "https://edit.example" }))).toMatchObject({ ok: true });
    const d = await getApplicationDetail(a.supabase, id);
    expect(d).toMatchObject({ memo: "カジュアル面談の印象が良い", posting: { title: "新タイトル", location: "大阪府" }, company: { website: "https://edit.example" } });
  });

  it("求人分析：プロンプトに経歴と求人を含め（氏名は含めない）、結果を保存して適合度を反映", async () => {
    const id = await create({ companyName: "分析株式会社", title: "Goエンジニア", requiredSkills: "Go" });
    const prompt = await actions.getJobAnalysisPrompt(id);
    expect(prompt.ok).toBe(true);
    const text = prompt.ok ? prompt.data!.prompt : "";
    expect(text).toContain("分析株式会社");
    expect(text).toContain("年齢：35");
    expect(text).not.toContain("求人 太郎");

    expect(await actions.saveJobAnalysisAnswer(id, "{ broken")).toMatchObject({ ok: false });
    expect(await actions.saveJobAnalysisAnswer(id, "```json\n" + JSON.stringify(ANALYSIS) + "\n```")).toMatchObject({ ok: true });
    const d = await getApplicationDetail(a.supabase, id);
    expect(d?.matchScore).toBe(82);
    expect(d?.jobAnalysis?.stored.result.pros).toEqual(["裁量が大きい"]);
    const { rows } = await pg.query("select model, score, job_posting_id is not null as has_posting from ai_analysis where application_id = $1", [id]);
    expect(rows).toEqual([{ model: "external", score: 82, has_posting: true }]);
  });

  it("企業研究：結果を保存し、企業情報に反映（http(s) 以外の出典URLは除く）", async () => {
    const id = await create({ companyName: "研究株式会社", title: "SRE" });
    expect((await actions.getCompanyResearchPrompt(id)).ok).toBe(true);
    expect(await actions.saveCompanyResearchAnswer(id, JSON.stringify(RESEARCH))).toMatchObject({ ok: true });
    const d = await getApplicationDetail(a.supabase, id);
    expect(d?.company).toMatchObject({ overview: "クラウド会計のSaaS企業", industry: "SaaS" });
    expect(d?.companyResearch?.stored.result.sources.map((s) => s.url)).toEqual(["https://corp.example"]);
  });

  it("AI求人検索：条件からプロンプトを作り、選んだ求人だけを「気になる」で登録", async () => {
    const prompt = await actions.getJobSearchPrompt({ jobTypes: "SRE", locations: "東京都", salaryMin: "700" });
    expect(prompt.ok && prompt.data!.prompt).toContain("株式会社テスト"); // 登録済み企業を除外するよう伝える
    const answer = JSON.stringify({
      results: [
        { companyName: "検索A社", title: "SRE", location: "東京都", salaryMin: 900, salaryMax: 700, url: "https://a.example/job", source: "A社採用", fetchedAt: "2026-12-23T10:00:00+09:00", fitScore: 77, reason: "Go経験" },
        { companyName: "検索B社", title: "SRE", location: null, salaryMin: null, salaryMax: null, url: "javascript:alert(1)", source: "?", fetchedAt: "x", fitScore: 50, reason: "?" },
      ],
      note: null,
    });
    const parsed = await actions.parseJobSearchAnswer(answer);
    expect(parsed.ok && parsed.data!.results.map((r) => r.urlValid)).toEqual([true, false]);

    // URLが不正なものは登録できない
    const results = parsed.ok ? parsed.data!.results : [];
    expect(await actions.registerSearchResults([results[1]])).toMatchObject({ ok: false });
    expect(await actions.registerSearchResults([results[0]])).toMatchObject({ ok: true, data: { count: 1 } });
    const app = (await listApplications(a.supabase)).find((x) => x.company.name === "検索A社");
    expect(app).toMatchObject({ status: "interested", matchScore: 77, posting: { salaryMin: 700, salaryMax: 900, source: "AI求人検索（A社採用）", url: "https://a.example/job" } });
    expect(app?.memo).toContain("Go経験");
  });

  it("URLからの取得は内部アドレスを拒否する", async () => {
    expect(await actions.fetchJobPage("http://127.0.0.1:54330/")).toMatchObject({ ok: false });
    expect(await actions.fetchJobPage("file:///etc/passwd")).toMatchObject({ ok: false });
    expect(await actions.getPostingPrompt({ url: null, pageText: null })).toMatchObject({ ok: false });
    const p = await actions.getPostingPrompt({ url: null, pageText: "株式会社貼付 求人本文" });
    expect(p.ok && p.data!.prompt).toContain("株式会社貼付");
  });

  it("AIチャットの参照情報に応募先一覧を含める", async () => {
    const { context } = await buildChatInputs(a.supabase, null, "どこに応募すべき？");
    expect(context).toContain("<jobs>");
    expect(context).toContain("分析株式会社");
  });

  it("他のユーザーの応募先は見えず、操作もできない", async () => {
    const id = await create({ companyName: "Aの会社", title: "秘密の求人" });
    signInAs(b, USER_B);
    expect(await listApplications(b.supabase)).toEqual([]);
    expect(await getApplicationDetail(b.supabase, id)).toBeNull();
    expect(await actions.updateApplicationStatus({ ok: true }, form({ id, status: "rejected" }))).toMatchObject({ ok: false });
    expect(await actions.saveApplicationMemo({ ok: true }, form({ id, memo: "x" }))).toMatchObject({ ok: false });
    expect(await actions.addInterview({ ok: true }, form({ applicationId: id, stage: "first", scheduledAt: "2030-01-01T10:00" }))).toMatchObject({ ok: false });
    expect(await actions.saveJobAnalysisAnswer(id, JSON.stringify(ANALYSIS))).toMatchObject({ ok: false });
    expect(await actions.getJobAnalysisPrompt(id)).toMatchObject({ ok: false });
    expect(await actions.deleteApplication(id)).toMatchObject({ ok: false });

    // 他人の企業を参照する応募先は作れない（所有者チェック）
    const { rows } = await pg.query("select company_id from applications where id = $1", [id]);
    const { error } = await b.supabase.from("applications").insert({ company_id: rows[0].company_id });
    expect(error).not.toBeNull();

    signInAs(a, USER_A);
    expect((await getApplicationDetail(a.supabase, id))?.status).toBe("interested");
  });

  it("削除：応募先と求人を削除し、他で使っていない企業も削除する", async () => {
    const id = await create({ companyName: "削除株式会社", title: "x" });
    await actions.addInterview({ ok: true }, form({ applicationId: id, stage: "first", scheduledAt: "2030-01-01T10:00" }));
    expect(await actions.deleteApplication(id)).toMatchObject({ ok: true });
    const { rows } = await pg.query(
      `select (select count(*) from companies where name = '削除株式会社')::int as c,
              (select count(*) from interviews where application_id = $1)::int as i`,
      [id],
    );
    expect(rows[0]).toEqual({ c: 0, i: 0 });

    // 他の応募先で使っている企業は残す
    const keep = (await listApplications(a.supabase)).filter((x) => x.company.name === "株式会社テスト");
    await actions.deleteApplication(keep[0].id);
    expect((await listApplications(a.supabase)).some((x) => x.company.name === "株式会社テスト")).toBe(true);
  });

  it("デモモードでは保存しない", async () => {
    state.auth = { mode: "demo" } as AuthContext;
    expect(await actions.createApplication({ ok: true }, form({ companyName: "x", title: "y" }))).toMatchObject({ ok: false, error: expect.stringMatching(/デモモード/) });
  });
});
