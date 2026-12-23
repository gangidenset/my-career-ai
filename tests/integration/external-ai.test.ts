/**
 * 任意のAIにプロンプトを貼り付ける方式（アプリからAI APIを呼ばない）の統合テスト。
 * 実際の PostgreSQL（RLS有効）+ PostgREST に対して Server Action を実行する。
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/lib/auth";
import { SUMMARY_END, SUMMARY_START } from "@/lib/agent/summary-block";
import { clientFor, integrationConfigured } from "../support/integration-client";
import { SAMPLE_CAREER_ANALYSIS } from "../support/fake-agent-anthropic";

const state = vi.hoisted(() => ({ auth: { mode: "demo" } as AuthContext }));

vi.mock("@/lib/auth", () => ({ getAuthContext: async () => state.auth }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
// APIキーなし（アプリからAIを呼ばない）
vi.mock("@/lib/ai/config", () => ({
  AI_MODEL: "claude-opus-5-6",
  createAnthropicClient: () => null,
  isAiConfigured: () => false,
}));

const { getChatPrompt, saveChatAnswer, getCareerAnalysisPrompt, saveCareerAnalysisAnswer } = await import("@/app/(app)/agent/actions");
const { getDocumentPrompt, saveDocumentAnswer } = await import("@/app/(app)/profile/document-actions");
const { getConversation, getCareerAnalysis } = await import("@/lib/data/agent");

const USER_A = randomUUID();
const USER_B = randomUUID();
const DOC_ID = randomUUID();
const a = clientFor(USER_A);
const b = clientFor(USER_B);
const pg = new Client({ connectionString: process.env.INTEGRATION_PG_URL });

function signInAs(user: typeof a, id: string) {
  state.auth = { mode: "authenticated", supabase: user.supabase, user: { id, email: null } };
}

const answerWithSummary = (body: string, summary: string) => `${body}\n\n**${SUMMARY_START}**\n${summary}\n**${SUMMARY_END}**`;

describe.skipIf(!integrationConfigured)("任意のAIに貼り付ける方式（統合）", () => {
  beforeAll(async () => {
    await pg.connect();
    await pg.query("insert into auth.users (id) values ($1), ($2)", [USER_A, USER_B]);
    await pg.query(
      `insert into profiles (user_id, full_name, age) values ($1, '貼付 花子', 34)`,
      [USER_A],
    );
  });
  afterAll(async () => {
    await pg.end();
  });
  beforeEach(() => signInAs(a, USER_A));

  describe("AIチャット", () => {
    it("プロンプトを作るだけでは何も保存しない。氏名・電話番号は含めない", async () => {
      const res = await getChatPrompt({ conversationId: null, mode: "career", message: "強みを教えて。電話は090-1234-5678" });
      expect(res.ok).toBe(true);
      const prompt = res.ok ? res.data!.prompt : "";
      expect(prompt).toContain("年齢：34");
      expect(prompt).toContain("# 今回の相談\n強みを教えて。電話は[電話番号]");
      expect(prompt).toContain(SUMMARY_START);
      expect(prompt).not.toContain("貼付");
      expect(prompt).not.toContain("090-1234-5678");

      const { rows } = await pg.query("select count(*)::int as n from ai_conversations where user_id = $1", [USER_A]);
      expect(rows[0].n).toBe(0);
    });

    it("入力を検証する", async () => {
      expect(await getChatPrompt({ conversationId: null, mode: "career", message: "  " })).toMatchObject({ ok: false });
      expect(await getChatPrompt({ conversationId: null, mode: "unknown", message: "a" })).toMatchObject({ ok: false });
      expect(await saveChatAnswer({ conversationId: null, mode: "career", message: "a", answer: "" })).toMatchObject({
        ok: false,
        error: expect.stringMatching(/貼り付け/),
      });
    });

    it("回答を保存し、要約（長期記憶）を会話と次のプロンプトに使う", async () => {
      const first = await saveChatAnswer({
        conversationId: null,
        mode: "career",
        message: "強みを教えて",
        answer: answerWithSummary("## 結論\n設計力が強みです", "本人は設計力を強みとして確認。次は年収の相談予定"),
      });
      expect(first).toMatchObject({ ok: true, data: { summarySaved: true } });
      const id = first.ok ? first.data!.conversationId : "";

      const conv = await getConversation(a.supabase, id);
      expect(conv?.messages.map((m) => [m.role, m.content])).toEqual([
        ["user", "強みを教えて"],
        ["assistant", "## 結論\n設計力が強みです"],
      ]);
      expect(conv).toMatchObject({ summary: "本人は設計力を強みとして確認。次は年収の相談予定", summarizedMessageCount: 2, mode: "career" });

      // 続きの相談：直近の会話を含む
      const next = await getChatPrompt({ conversationId: id, mode: "career", message: "年収は上がる？" });
      const nextPrompt = next.ok ? next.data!.prompt : "";
      expect(nextPrompt).toContain("[本人]\n強みを教えて");
      expect(nextPrompt).toContain("[AI]\n## 結論\n設計力が強みです");

      // 要約のない回答：保存はするが、以前の要約を残す
      const second = await saveChatAnswer({ conversationId: id, mode: "career", message: "年収は上がる？", answer: "上がります" });
      expect(second).toMatchObject({ ok: true, data: { conversationId: id, summarySaved: false } });
      const after = await getConversation(a.supabase, id);
      expect(after?.messages).toHaveLength(4);
      expect(after?.summary).toBe("本人は設計力を強みとして確認。次は年収の相談予定");

      // 別の相談では、関連する過去の相談の要約を参照する
      const other = await getChatPrompt({ conversationId: null, mode: "consult", message: "設計力を活かせる求人は？" });
      expect(other.ok ? other.data!.prompt : "").toContain("本人は設計力を強みとして確認");
    });

    it("他人の相談には続けられない", async () => {
      const own = await saveChatAnswer({ conversationId: null, mode: "consult", message: "質問", answer: "回答" });
      const id = own.ok ? own.data!.conversationId : "";
      signInAs(b, USER_B);
      expect(await getChatPrompt({ conversationId: id, mode: "consult", message: "続き" })).toMatchObject({ ok: false, error: "相談が見つかりません" });
      expect(await saveChatAnswer({ conversationId: id, mode: "consult", message: "続き", answer: "x" })).toMatchObject({ ok: false });
      expect((await getConversation(a.supabase, id))?.messages).toHaveLength(2);
    });

    it("デモモードでは使えない", async () => {
      state.auth = { mode: "demo" } as AuthContext;
      expect((await getChatPrompt({ conversationId: null, mode: "career", message: "a" })).ok).toBe(false);
    });
  });

  describe("キャリア分析", () => {
    it("職歴・スキルが未登録ならプロンプトを作らない", async () => {
      signInAs(b, USER_B);
      expect(await getCareerAnalysisPrompt()).toMatchObject({ ok: false, error: expect.stringMatching(/職歴またはスキル/) });
    });

    it("回答（JSON）を検証して保存する。形式が違えば保存しない", async () => {
      await pg.query("insert into skills (user_id, category, name, years_of_experience) values ($1, 'skill', 'Go', 3)", [USER_A]);
      const prompt = await getCareerAnalysisPrompt();
      expect(prompt.ok ? prompt.data!.prompt : "").toContain("JSON Schema");

      const bad = await saveCareerAnalysisAnswer('{"summary": "途中まで"}');
      expect(bad).toMatchObject({ ok: false, error: expect.stringMatching(/形式と一致しません/) });

      const res = await saveCareerAnalysisAnswer("はい。\n```json\n" + JSON.stringify(SAMPLE_CAREER_ANALYSIS) + "\n```");
      expect(res.ok).toBe(true);
      const record = await getCareerAnalysis(a.supabase, res.ok ? res.data!.id : "");
      expect(record).toMatchObject({ summary: SAMPLE_CAREER_ANALYSIS.summary, analysis: { model: "external" } });
    });
  });

  describe("書類の解析", () => {
    beforeAll(async () => {
      await pg.query(
        `insert into documents (id, user_id, kind, title, storage_path, file_name, mime_type, size_bytes, extraction_status, extracted_text)
         values ($1, $2, 'cv', '職務経歴書', $3, 'cv.txt', 'text/plain', 100, 'done',
                 '職務経歴書 氏名 貼付花子 メール hanako@example.com 2018年 サンプル株式会社 エンジニア')`,
        [DOC_ID, USER_A, `${USER_A}/${DOC_ID}.txt`],
      );
    });

    it("プロンプトは連絡先を伏せ字にし、回答を確認画面用に保存する", async () => {
      const prompt = await getDocumentPrompt(DOC_ID);
      const text = prompt.ok ? prompt.data!.prompt : "";
      expect(text).toContain("サンプル株式会社");
      expect(text).not.toContain("hanako@example.com");

      const extraction = {
        profile: { full_name: null, age: null, location: null },
        careers: [{ kind: "work", organization: "サンプル株式会社", title: "エンジニア", start_date: "2018-04", end_date: null, is_current: true, description: null }],
        skills: [],
      };
      const res = await saveDocumentAnswer(DOC_ID, JSON.stringify(extraction));
      if (!res.ok) throw new Error(res.error);
      const { rows } = await pg.query("select ai_parse_status, extracted_data from documents where id = $1", [DOC_ID]);
      expect(rows[0]).toMatchObject({ ai_parse_status: "done", extracted_data: { model: "external", redactedCount: 1, result: extraction } });
    });

    it("他人の書類は扱えない", async () => {
      signInAs(b, USER_B);
      expect(await getDocumentPrompt(DOC_ID)).toMatchObject({ ok: false, error: "書類が見つかりません" });
      expect(await saveDocumentAnswer(DOC_ID, "{}")).toMatchObject({ ok: false, error: "書類が見つかりません" });
    });
  });
});
