import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { AgentAiError, describeApiError, describeStopReason } from "@/lib/agent/ai-errors";
import { analyzeCareer, readStoredCareerAnalysis } from "@/lib/agent/career-analysis";
import { needsSummaryUpdate, summarizeConversation } from "@/lib/agent/memory";
import { systemInstructions } from "@/lib/agent/prompts";
import { decodeEvents, encodeEvent } from "@/lib/agent/stream-protocol";
import { isTrustedJsonRequest } from "@/lib/request-guard";
import { fakeAgentAnthropic, SAMPLE_CAREER_ANALYSIS } from "../support/fake-agent-anthropic";

describe("キャリア分析", () => {
  it("構造化出力で分析し、保存形式で返す", async () => {
    const { client, calls } = fakeAgentAnthropic({ parsed: SAMPLE_CAREER_ANALYSIS });
    const stored = await analyzeCareer(client, "<profile>...</profile>", "claude-opus-5-6");
    expect(stored).toEqual({ version: 1, model: "claude-opus-5-6", result: SAMPLE_CAREER_ANALYSIS });
    const params = calls[0].params as { fallbacks: string; output_config: { effort: string } };
    expect(params.fallbacks).toBe("default");
    expect(params.output_config.effort).toBe("medium");
    expect(readStoredCareerAnalysis(stored)).toEqual(stored);
    expect(readStoredCareerAnalysis({ version: 1, model: "m", result: {} })).toBeNull();
  });

  it("拒否・形式不一致はエラーにする", async () => {
    for (const parseStopReason of ["refusal", "schema_enforcement_failed", "max_tokens"]) {
      const { client } = fakeAgentAnthropic({ parsed: SAMPLE_CAREER_ANALYSIS, parseStopReason });
      await expect(analyzeCareer(client, "x", "m")).rejects.toThrow(AgentAiError);
    }
  });
});

describe("長期記憶（会話の要約）", () => {
  it("一定数のメッセージがたまったら要約を更新する", () => {
    expect(needsSummaryUpdate(5, 0)).toBe(false);
    expect(needsSummaryUpdate(6, 0)).toBe(true);
    expect(needsSummaryUpdate(10, 6)).toBe(false);
    expect(needsSummaryUpdate(12, 6)).toBe(true);
  });

  it("前回の要約と新しいメッセージ（伏せ字化）から要約を作る", async () => {
    const { client, calls } = fakeAgentAnthropic({ parsed: { summary: "  要約です  " } });
    const summary = await summarizeConversation(client, "m", "前回の要約", [
      { role: "user", content: "電話は 090-1111-2222 です" },
      { role: "assistant", content: "承知しました" },
    ]);
    expect(summary).toBe("要約です");
    const content = (calls[0].params as { messages: { content: string }[] }).messages[0].content;
    expect(content).toContain("<previous_summary>\n前回の要約");
    expect(content).toContain("[本人] 電話は [電話番号] です");
    expect(content).not.toContain("090-1111-2222");
  });
});

describe("相談モードの指示", () => {
  it("共通の制約（外部への操作をしない）とモード別の指示を含む", () => {
    const text = systemInstructions("interview");
    expect(text).toContain("求人への応募、企業へのメール送信");
    expect(text).toContain("面接対策");
    expect(systemInstructions("career")).not.toBe(text);
  });
});

describe("ストリーミングの形式", () => {
  it("行単位でエンコード・デコードし、未完の行は残す", () => {
    const raw = encodeEvent({ type: "text", text: "あ" }) + encodeEvent({ type: "done", messageId: "1" });
    const half = raw.slice(0, raw.length - 5);
    const first = decodeEvents(half);
    expect(first.events).toEqual([{ type: "text", text: "あ" }]);
    const second = decodeEvents(first.rest + raw.slice(raw.length - 5));
    expect(second.events).toEqual([{ type: "done", messageId: "1" }]);
    expect(decodeEvents("壊れた行\n").events).toEqual([]);
  });
});

describe("エラーメッセージ", () => {
  it("利用者向けの文章にする（詳細は出さない）", () => {
    expect(describeStopReason("refusal")).toMatch(/回答できません/);
    expect(describeApiError(new AgentAiError("表示用"))).toBe("表示用");
    const rateLimit = new Anthropic.APIError(429, undefined, "rate limited", new Headers());
    expect(describeApiError(rateLimit)).toMatch(/集中/);
    const auth = new Anthropic.APIError(401, undefined, "bad key sk-ant-xxx", new Headers());
    expect(describeApiError(auth)).not.toContain("sk-ant");
    expect(describeApiError(new Error("x"))).toMatch(/通信に失敗/);
  });
});

describe("Route Handler のCSRF対策", () => {
  const req = (headers: Record<string, string>) => new Request("http://localhost:3000/api/agent/chat", { method: "POST", headers });
  it("JSON以外・別サイトからのリクエストを拒否", () => {
    expect(isTrustedJsonRequest(req({ "content-type": "application/json", host: "localhost:3000", origin: "http://localhost:3000" }))).toBe(true);
    expect(isTrustedJsonRequest(req({ "content-type": "application/json", host: "localhost:3000" }))).toBe(true);
    expect(isTrustedJsonRequest(req({ "content-type": "text/plain", host: "localhost:3000" }))).toBe(false);
    expect(isTrustedJsonRequest(req({ "content-type": "application/json", host: "localhost:3000", origin: "https://evil.example" }))).toBe(false);
    expect(isTrustedJsonRequest(req({ "content-type": "application/json", host: "localhost:3000", origin: "null" }))).toBe(false);
  });
});
