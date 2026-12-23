/**
 * 書類・面接対策（Phase 5）の統合テスト。PostgreSQL（RLS・所有者チェック有効）+ PostgREST に対して実行する。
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
const writing = await import("@/app/(app)/profile/writing/actions");
const interviews = await import("@/app/(app)/jobs/interview-actions");
const { getDraft, listDrafts } = await import("@/lib/data/writing");
const { getInterview, listInterviewAnalyses } = await import("@/lib/data/interviews");
const { getApplicationDetail } = await import("@/lib/data/jobs");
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

const DRAFT = { title: "志望動機（面接株式会社）", content: "御社の決済基盤に…", points: ["Go経験"], missingInfo: ["入社時期"] };
const QUESTIONS = {
  questions: [
    { category: "経歴", question: "自己紹介をしてください", intent: "要約力", answerExample: "私は…", tips: "1分で" },
    { category: "志望動機", question: "なぜ当社ですか", intent: "志望度", answerExample: "御社の…", tips: "具体的に" },
  ],
};
const EVALUATION = {
  overallScore: 72,
  summary: "具体性があるが結論が遅い",
  items: [{ question: "自己紹介をしてください", score: 70, evaluation: "長い", improvements: ["結論から"], improvedAnswer: "…" }],
  nextFocus: ["結論から話す"],
};
const REFLECTION = { summary: "技術質問は良好", goodPoints: ["設計の説明"], improvements: ["逆質問の準備"], nextPreparation: ["事業理解"], likelyNextQuestions: ["キャリアプラン"] };

let applicationId = "";
let interviewId = "";

describe.skipIf(!integrationConfigured)("書類・面接対策（統合）", () => {
  beforeAll(async () => {
    await pg.connect();
    await pg.query("insert into auth.users (id) values ($1), ($2)", [USER_A, USER_B]);
    await pg.query("insert into profiles (user_id, full_name, age) values ($1, '面接 次郎', 30)", [USER_A]);
    signInAs(a, USER_A);
    const res = await jobs.createApplication({ ok: true }, form({ companyName: "面接株式会社", title: "SRE", requiredSkills: "Go" }));
    applicationId = res.ok ? res.data!.id : "";
    await jobs.addInterview({ ok: true }, form({ applicationId, stage: "first", scheduledAt: "" })); // 日時未定でも登録できる
    const { rows } = await pg.query("select id from interviews where application_id = $1", [applicationId]);
    interviewId = rows[0].id;
  });
  afterAll(async () => {
    await pg.end();
  });
  beforeEach(() => signInAs(a, USER_A));

  describe("書類作成", () => {
    it("プロンプト：応募先の求人を含め、氏名は含めない。何も保存しない", async () => {
      const res = await writing.getDraftPrompt({ docType: "motivation", applicationId, request: "300字で" });
      const prompt = res.ok ? res.data!.prompt : "";
      expect(prompt).toContain("面接株式会社");
      expect(prompt).toContain("年齢：30");
      expect(prompt).toContain("300字で");
      expect(prompt).not.toContain("面接 次郎");
      expect(await listDrafts(a.supabase)).toEqual([]);
      expect(await writing.getDraftPrompt({ docType: "motivation", applicationId: "" })).toMatchObject({ ok: false });
    });

    it("AIの回答を第1版として保存し、編集・AI改善で版が増える。応募履歴にも残る", async () => {
      const input = { docType: "motivation", applicationId };
      expect(await writing.saveDraftAnswer(input, "壊れた回答")).toMatchObject({ ok: false });
      const saved = await writing.saveDraftAnswer(input, "```json\n" + JSON.stringify(DRAFT) + "\n```");
      expect(saved.ok).toBe(true);
      const groupId = saved.ok ? saved.data!.groupId : "";

      let draft = await getDraft(a.supabase, groupId);
      expect(draft).toMatchObject({ title: DRAFT.title, docType: "motivation", applicationId, companyName: "面接株式会社", latestVersion: 1, finalVersion: null });
      expect(draft?.versions[0]).toMatchObject({ createdBy: "ai", content: DRAFT.content });
      expect(draft?.versions[0].changeNote).toContain("確認したいこと：入社時期");

      expect(await writing.saveDraftVersion({ ok: true }, form({ groupId, content: "本人が直した志望動機", changeNote: "表現を修正" }))).toMatchObject({ ok: true });
      expect(await writing.saveDraftVersion({ ok: true }, form({ groupId, content: " " }))).toMatchObject({ ok: false });

      const improve = await writing.getImprovePrompt({ groupId, request: "もっと簡潔に" });
      expect(improve.ok && improve.data!.prompt).toContain("本人が直した志望動機");
      expect(await writing.saveImproveAnswer(groupId, JSON.stringify({ content: "簡潔な志望動機", changes: ["短くした"], missingInfo: [] }))).toMatchObject({ ok: true });

      draft = await getDraft(a.supabase, groupId);
      expect(draft?.versions.map((v) => [v.version, v.createdBy])).toEqual([[3, "ai"], [2, "user"], [1, "ai"]]);

      const detail = await getApplicationDetail(a.supabase, applicationId);
      expect(detail?.history.map((h) => h.summary)).toEqual(expect.arrayContaining(["志望動機：AIで下書きを作成", "志望動機：第3版を保存（AIで改善）"]));
    });

    it("最終確定は1つの版だけ。確定・取り消しは履歴に残る", async () => {
      const [summary] = await listDrafts(a.supabase, { applicationId });
      const draft = await getDraft(a.supabase, summary.groupId);
      const v1 = draft!.versions.find((v) => v.version === 1)!;
      const v3 = draft!.versions.find((v) => v.version === 3)!;
      expect(await writing.setFinalVersion(v1.id, true)).toMatchObject({ ok: true });
      expect(await writing.setFinalVersion(v3.id, true)).toMatchObject({ ok: true });
      expect((await getDraft(a.supabase, summary.groupId))?.versions.filter((v) => v.isFinal).map((v) => v.version)).toEqual([3]);
      expect(await writing.setFinalVersion(v3.id, false)).toMatchObject({ ok: true });
      expect((await getDraft(a.supabase, summary.groupId))?.finalVersion).toBeNull();
    });

    it("自分で書いた書類（応募先なし）", async () => {
      const res = await writing.createManualDraft({ ok: true }, form({ docType: "self_pr", applicationId: "", title: "", content: "私の強みは…" }));
      expect(res.ok).toBe(true);
      const draft = await getDraft(a.supabase, res.ok ? res.data!.groupId : "");
      expect(draft).toMatchObject({ applicationId: null, versions: [{ createdBy: "user", version: 1 }] });
    });
  });

  describe("面接対策", () => {
    it("想定質問：プロンプト→保存。自分の回答は作り直しても引き継ぐ。履歴に残る", async () => {
      const prompt = await interviews.getQuestionsPrompt(interviewId);
      expect(prompt.ok && prompt.data!.prompt).toContain("一次面接");
      expect(await interviews.saveQuestionsAnswer(interviewId, JSON.stringify({ questions: [] }))).toMatchObject({ ok: false });
      expect(await interviews.saveQuestionsAnswer(interviewId, JSON.stringify(QUESTIONS))).toMatchObject({ ok: true });

      let interview = await getInterview(a.supabase, interviewId);
      expect(interview?.prep.map((q) => q.question)).toEqual(["自己紹介をしてください", "なぜ当社ですか"]);
      const first = interview!.prep[0];
      expect(await interviews.saveMyAnswer({ interviewId, questionId: first.id, myAnswer: "私はSREとして…" })).toMatchObject({ ok: true });
      expect(await interviews.saveMyAnswer({ interviewId, questionId: "unknown", myAnswer: "x" })).toMatchObject({ ok: false });

      await interviews.saveQuestionsAnswer(interviewId, JSON.stringify(QUESTIONS));
      interview = await getInterview(a.supabase, interviewId);
      expect(interview?.prep[0].myAnswer).toBe("私はSREとして…");
      const kinds = (await listInterviewAnalyses(a.supabase, applicationId)).map((x) => x.stored.kind);
      expect(kinds).toEqual(["questions", "questions"]);
    });

    it("模擬面接：回答を評価プロンプトに含め、評価と回答を保存", async () => {
      const answers = [
        { question: "自己紹介をしてください", answer: "SREを5年…" },
        { question: "なぜ当社ですか", answer: "" },
      ];
      const prompt = await interviews.getMockEvaluationPrompt({ interviewId, answers });
      const text = prompt.ok ? prompt.data!.prompt : "";
      expect(text).toContain("SREを5年");
      expect(text).not.toContain("なぜ当社ですか"); // 未回答は評価しない
      expect(await interviews.getMockEvaluationPrompt({ interviewId, answers: [{ question: "Q", answer: "" }] })).toMatchObject({ ok: false });

      expect(await interviews.saveMockEvaluation({ interviewId, answers }, JSON.stringify(EVALUATION))).toMatchObject({ ok: true });
      const [latest] = await listInterviewAnalyses(a.supabase, applicationId);
      expect(latest.stored).toMatchObject({ kind: "mock", answers: [{ question: "自己紹介をしてください" }], result: { overallScore: 72 } });
      const { rows } = await pg.query("select score from ai_analysis where id = $1", [latest.id]);
      expect(rows[0].score).toBe(72);
    });

    it("面接後の記録と振り返り。次の想定質問のプロンプトに過去の記録が入る", async () => {
      expect(await interviews.getReflectionPrompt(interviewId)).toMatchObject({ ok: false }); // 記録がまだない
      expect(
        await interviews.saveInterviewRecord({ interviewId, asked: [{ question: "障害対応の経験は？", answer: "夜間対応を…" }], reflection: "逆質問が弱かった", result: "passed" }),
      ).toMatchObject({ ok: true });
      const prompt = await interviews.getReflectionPrompt(interviewId);
      expect(prompt.ok && prompt.data!.prompt).toContain("障害対応の経験は？");
      expect(await interviews.saveReflectionAnswer(interviewId, JSON.stringify(REFLECTION))).toMatchObject({ ok: true });

      // 次の面接（二次）の想定質問：一次の質問・振り返り・改善点を参照
      await jobs.addInterview({ ok: true }, form({ applicationId, stage: "second", scheduledAt: "2030-03-01T10:00" }));
      const { rows } = await pg.query("select id from interviews where application_id = $1 and stage = 'second'", [applicationId]);
      const next = await interviews.getQuestionsPrompt(rows[0].id);
      const text = next.ok ? next.data!.prompt : "";
      expect(text).toContain("障害対応の経験は？");
      expect(text).toContain("逆質問が弱かった");
      expect(text).toContain("逆質問の準備");
      expect(text).toContain("結論から話す");

      const detail = await getApplicationDetail(a.supabase, applicationId);
      expect(detail?.interviews.find((i) => i.id === interviewId)).toMatchObject({ result: "passed", prepared: true });
    });

    it("AIチャットの参照情報に面接の振り返りを含める", async () => {
      const { context } = await buildChatInputs(a.supabase, null, "次の面接どうする？");
      expect(context).toContain("最近の面接対策・振り返り");
      expect(context).toContain("技術質問は良好");
    });
  });

  it("他のユーザーの書類・面接は見えず、操作もできない", async () => {
    const [draft] = await listDrafts(a.supabase);
    signInAs(b, USER_B);
    expect(await listDrafts(b.supabase)).toEqual([]);
    expect(await getDraft(b.supabase, draft.groupId)).toBeNull();
    expect(await writing.saveDraftVersion({ ok: true }, form({ groupId: draft.groupId, content: "乗っ取り" }))).toMatchObject({ ok: false });
    expect(await writing.getImprovePrompt({ groupId: draft.groupId })).toMatchObject({ ok: false });
    expect(await writing.deleteDraft(draft.groupId)).toMatchObject({ ok: false });
    expect(await writing.getDraftPrompt({ docType: "motivation", applicationId })).toMatchObject({ ok: false });
    expect(await writing.saveDraftAnswer({ docType: "motivation", applicationId }, JSON.stringify(DRAFT))).toMatchObject({ ok: false });
    expect(await interviews.getQuestionsPrompt(interviewId)).toMatchObject({ ok: false });
    expect(await interviews.saveInterviewRecord({ interviewId, asked: [], reflection: "", result: "failed" })).toMatchObject({ ok: false });
    // 直接書き込んでも、他人の書類に版を追加できない
    const { error } = await b.supabase.from("document_versions").insert({ group_id: draft.groupId, doc_type: draft.docType, version: 99, content: "x" });
    expect(error).not.toBeNull();

    signInAs(a, USER_A);
    expect((await getInterview(a.supabase, interviewId))?.result).toBe("passed");
  });

  it("書類の削除", async () => {
    const [draft] = await listDrafts(a.supabase, { applicationId });
    expect(await writing.deleteDraft(draft.groupId)).toMatchObject({ ok: true });
    expect(await getDraft(a.supabase, draft.groupId)).toBeNull();
  });
});
