/**
 * Phase 3：AIチャットの Route Handler とキャリア分析の Server Action を、
 * 実際の PostgreSQL（RLS有効）+ PostgREST に対して実行する統合テスト。Claude API は代替実装。
 */
import { randomUUID } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatStreamEvent } from "@/lib/agent/stream-protocol";
import type { AuthContext } from "@/lib/auth";
import { clientFor, integrationConfigured } from "../support/integration-client";
import { fakeAgentAnthropic, SAMPLE_CAREER_ANALYSIS } from "../support/fake-agent-anthropic";

const state = vi.hoisted(() => ({
  auth: { mode: "demo" } as AuthContext,
  client: null as unknown,
  afterTasks: [] as (() => Promise<void>)[],
}));

vi.mock("@/lib/auth", () => ({ getAuthContext: async () => state.auth }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => Promise<void>) => state.afterTasks.push(task),
}));
vi.mock("@/lib/ai/config", () => ({
  AI_MODEL: "claude-opus-5-6",
  createAnthropicClient: () => state.client,
  isAiConfigured: () => state.client !== null,
}));

const { POST } = await import("@/app/api/agent/chat/route");
const { runCareerAnalysis, saveAnalysisFeedback, deleteAnalysis, deleteConversation } = await import("@/app/(app)/agent/actions");
const { getConversation, getCareerAnalysis, listConversations } = await import("@/lib/data/agent");

const USER_A = randomUUID();
const USER_B = randomUUID();
const a = clientFor(USER_A);
const b = clientFor(USER_B);
const pg = new Client({ connectionString: process.env.INTEGRATION_PG_URL });

function signInAs(user: typeof a, id: string) {
  state.auth = { mode: "authenticated", supabase: user.supabase, user: { id, email: null } };
}

function useAi(options: Parameters<typeof fakeAgentAnthropic>[0] = {}) {
  const fake = fakeAgentAnthropic(options);
  state.client = fake.client as Anthropic;
  return fake;
}

function chatRequest(body: unknown, contentType = "application/json") {
  return new Request("http://localhost:3000/api/agent/chat", {
    method: "POST",
    headers: { "content-type": contentType, host: "localhost:3000", origin: "http://localhost:3000" },
    body: JSON.stringify(body),
  });
}

async function readEvents(res: Response): Promise<ChatStreamEvent[]> {
  const text = await res.text();
  return text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as ChatStreamEvent);
}

async function runAfterTasks() {
  const tasks = state.afterTasks.splice(0);
  for (const task of tasks) await task();
}

describe.skipIf(!integrationConfigured)("AI転職エージェント（統合）", () => {
  beforeAll(async () => {
    await pg.connect();
    await pg.query("insert into auth.users (id) values ($1), ($2)", [USER_A, USER_B]);
    await pg.query(
      `insert into profiles (user_id, full_name, age, desired_job_types) values ($1, '統合 太郎', 30, '{テックリード}')`,
      [USER_A],
    );
  });
  afterAll(async () => {
    await pg.end();
  });
  beforeEach(() => {
    signInAs(a, USER_A);
    state.client = null;
    state.afterTasks.length = 0;
  });

  describe("リクエストの検証", () => {
    it("JSON以外・別サイトからのリクエストは拒否（CSRF対策）", async () => {
      useAi();
      expect((await POST(chatRequest({}, "text/plain"))).status).toBe(403);
      const cross = new Request("http://localhost:3000/api/agent/chat", {
        method: "POST",
        headers: { "content-type": "application/json", host: "localhost:3000", origin: "https://evil.example" },
        body: "{}",
      });
      expect((await POST(cross)).status).toBe(403);
    });

    it("デモモード・AI未設定・不正な入力", async () => {
      state.auth = { mode: "demo" };
      expect((await POST(chatRequest({ conversationId: null, mode: "career", message: "x" }))).status).toBe(403);
      signInAs(a, USER_A);
      expect((await POST(chatRequest({ conversationId: null, mode: "career", message: "x" }))).status).toBe(503);
      useAi();
      const empty = await POST(chatRequest({ conversationId: null, mode: "career", message: "  " }));
      expect(empty.status).toBe(400);
      expect(((await empty.json()) as { error: string }).error).toMatch(/入力/);
      expect((await POST(chatRequest({ conversationId: null, mode: "unknown", message: "x" }))).status).toBe(400);
      expect((await POST(chatRequest({ conversationId: null, mode: "career", message: "あ".repeat(4001) }))).status).toBe(400);
    });
  });

  describe("相談と履歴の保存・長期記憶", () => {
    let conversationId = "";

    it("新しい相談：応答をストリーミングし、会話・メッセージ・要約を保存する", async () => {
      const { calls } = useAi({ chunks: ["年収アップには", "上流工程の経験が有効です。"] });
      const res = await POST(chatRequest({ conversationId: null, mode: "career", message: "年収アップの方法を教えて" }));
      expect(res.headers.get("content-type")).toContain("ndjson");
      const events = await readEvents(res);
      expect(events.map((e) => e.type)).toEqual(["conversation", "text", "text", "done"]);
      conversationId = (events[0] as { id: string }).id;

      // AIに送った内容：氏名は含めず、プロフィールと指示を含む
      const params = calls[0].params as { system: { text: string }[]; messages: { role: string; content: string }[] };
      expect(params.system[0].text).toContain("キャリア分析");
      expect(params.system[1].text).toContain("テックリード");
      expect(params.system[1].text).not.toContain("統合 太郎");
      expect(params.messages).toEqual([{ role: "user", content: "年収アップの方法を教えて" }]);

      const conv = await getConversation(a.supabase, conversationId);
      expect(conv).toMatchObject({ mode: "career", title: "年収アップの方法を教えて" });
      expect(conv!.messages.map((m) => [m.role, m.content])).toEqual([
        ["user", "年収アップの方法を教えて"],
        ["assistant", "年収アップには上流工程の経験が有効です。"],
      ]);
      const { rows } = await pg.query("select metadata from ai_messages where conversation_id = $1 and role = 'assistant'", [conversationId]);
      expect(rows[0].metadata).toMatchObject({ model: "claude-opus-5-6", usage: { input_tokens: 1200, output_tokens: 300 } });

      // 応答の送信後に要約（長期記憶）を作成
      expect(state.afterTasks).toHaveLength(1);
      await runAfterTasks();
      const updated = await getConversation(a.supabase, conversationId);
      expect(updated).toMatchObject({ summary: expect.stringContaining("年収アップ"), summarizedMessageCount: 2 });
    });

    it("続きの相談：これまでの会話を送り、別の相談の要約を記憶として参照する", async () => {
      // 別の相談（年収の話題）を作っておく
      useAi();
      const first = await readEvents(await POST(chatRequest({ conversationId: null, mode: "consult", message: "面接の準備について" })));
      await runAfterTasks();
      const otherId = (first[0] as { id: string }).id;

      const { calls } = useAi({ chunks: ["了解です。"] });
      const events = await readEvents(await POST(chatRequest({ conversationId, mode: "interview", message: "年収アップの具体的な行動は？" })));
      expect(events.at(-1)?.type).toBe("done");

      const params = calls[0].params as { system: { text: string }[]; messages: { role: string; content: string }[] };
      expect(params.messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
      // モードは会話作成時のものを維持
      expect(params.system[0].text).toContain("キャリア分析");
      // 過去の相談（別の会話）の要約が記憶として渡される
      expect(params.system[1].text).toContain("<memory>");
      expect(params.system[1].text).toContain("過去の相談の要約");

      const list = await listConversations(a.supabase);
      expect(list[0].id).toBe(conversationId); // 更新した会話が先頭
      expect(list.map((c) => c.id)).toContain(otherId);
    });

    it("AIが回答を拒否・通信エラーの場合は回答を保存しない", async () => {
      useAi({ stopReason: "refusal" });
      let events = await readEvents(await POST(chatRequest({ conversationId, mode: "career", message: "質問1" })));
      expect(events.at(-1)).toMatchObject({ type: "error", message: expect.stringMatching(/回答できません/) });

      useAi({ streamError: new Error("socket hang up") });
      events = await readEvents(await POST(chatRequest({ conversationId, mode: "career", message: "質問2" })));
      expect(events.at(-1)).toMatchObject({ type: "error" });

      const conv = await getConversation(a.supabase, conversationId);
      const lastTwo = conv!.messages.slice(-2).map((m) => m.role);
      expect(lastTwo).toEqual(["user", "user"]); // 本人のメッセージのみ保存
      expect(state.afterTasks).toHaveLength(0);
    });

    it("他人の相談は参照・追記・削除できない", async () => {
      signInAs(b, USER_B);
      useAi();
      const res = await POST(chatRequest({ conversationId, mode: "career", message: "のぞき見" }));
      expect(res.status).toBe(404);
      expect(await listConversations(b.supabase)).toEqual([]);
      expect((await deleteConversation(conversationId)).ok).toBe(false);

      signInAs(a, USER_A);
      expect(await getConversation(a.supabase, conversationId)).not.toBeNull();
    });

    it("相談を削除するとメッセージも削除される", async () => {
      expect((await deleteConversation(conversationId)).ok).toBe(true);
      expect(await getConversation(a.supabase, conversationId)).toBeNull();
      const { rows } = await pg.query("select count(*)::int as n from ai_messages where conversation_id = $1", [conversationId]);
      expect(rows[0].n).toBe(0);
    });
  });

  describe("キャリア分析", () => {
    it("職歴・スキルが未登録なら実行しない", async () => {
      const fake = useAi({ parsed: SAMPLE_CAREER_ANALYSIS });
      expect(await runCareerAnalysis()).toMatchObject({ ok: false, error: expect.stringMatching(/職歴またはスキル/) });
      expect(fake.calls).toHaveLength(0);
    });

    it("分析を保存し、評価・コメントを登録すると次回の相談で参照される", async () => {
      await pg.query("insert into skills (user_id, category, name, years_of_experience) values ($1, 'skill', 'TypeScript', 5)", [USER_A]);
      useAi({ parsed: SAMPLE_CAREER_ANALYSIS });
      const res = await runCareerAnalysis();
      expect(res.ok).toBe(true);
      const id = res.ok ? res.data!.id : "";

      const record = await getCareerAnalysis(a.supabase, id);
      expect(record).toMatchObject({ summary: SAMPLE_CAREER_ANALYSIS.summary, analysis: { result: SAMPLE_CAREER_ANALYSIS } });

      const fd = new FormData();
      fd.append("id", id);
      fd.append("rating", "4");
      fd.append("feedback", "マネジメント経験は5名です");
      expect((await saveAnalysisFeedback({ ok: true }, fd)).ok).toBe(true);

      const { calls } = useAi();
      await readEvents(await POST(chatRequest({ conversationId: null, mode: "consult", message: "次の行動は？" })));
      const system = (calls[0].params as { system: { text: string }[] }).system[1].text;
      expect(system).toContain("前回のキャリア分析");
      expect(system).toContain("本人のコメント・修正：マネジメント経験は5名です");

      // 他人は参照・削除できない
      signInAs(b, USER_B);
      expect(await getCareerAnalysis(b.supabase, id)).toBeNull();
      expect((await deleteAnalysis(id)).ok).toBe(false);

      signInAs(a, USER_A);
      expect((await deleteAnalysis(id)).ok).toBe(true);
      expect(await getCareerAnalysis(a.supabase, id)).toBeNull();
    });

    it("AIのエラーは利用者向けの文章で返し、保存しない", async () => {
      useAi({ parsed: SAMPLE_CAREER_ANALYSIS, parseStopReason: "refusal" });
      expect(await runCareerAnalysis()).toMatchObject({ ok: false, error: expect.stringMatching(/回答できません/) });
      const { rows } = await pg.query("select count(*)::int as n from ai_analysis where user_id = $1", [USER_A]);
      expect(rows[0].n).toBe(0);
    });
  });
});
