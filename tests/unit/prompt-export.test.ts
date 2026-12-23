import { describe, expect, it } from "vitest";
import { z } from "zod";
import { careerAnalysisSchema } from "@/lib/agent/career-analysis";
import { buildCareerAnalysisPrompt, buildChatPrompt, extractSummaryBlock, SUMMARY_END, SUMMARY_START } from "@/lib/agent/prompt-export";
import { systemInstructions } from "@/lib/agent/prompts";
import { buildJsonPrompt, jsonSchemaText, parseJsonFromText, parsePastedJson } from "@/lib/ai/prompt-export";
import { buildResumePrompt, resumeExtractionSchema } from "@/lib/ai/resume-extraction";
import { SAMPLE_CAREER_ANALYSIS } from "../support/fake-agent-anthropic";

describe("parseJsonFromText", () => {
  it("```json のコードブロックから取り出す", () => {
    expect(parseJsonFromText('はい、結果です。\n```json\n{"a": 1}\n```\n以上です')).toEqual({ a: 1 });
  });
  it("前後に文章があってもオブジェクト部分を取り出す", () => {
    expect(parseJsonFromText('結果：{"a": {"b": [1, 2]}} です')).toEqual({ a: { b: [1, 2] } });
  });
  it("JSON がなければ null", () => {
    expect(parseJsonFromText("すみません、分かりません")).toBeNull();
    expect(parseJsonFromText("{ 壊れた: }")).toBeNull();
  });
});

describe("parsePastedJson", () => {
  const schema = z.object({ name: z.string(), age: z.number().int() });
  it("スキーマに合えば ok", () => {
    expect(parsePastedJson(schema, '{"name":"a","age":3}')).toEqual({ ok: true, data: { name: "a", age: 3 } });
  });
  it("合わなければ問題の項目を示す", () => {
    const r = parsePastedJson(schema, '{"name":"a","age":"三"}');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("age");
  });
  it("JSON がなければ貼り付け方を案内", () => {
    const r = parsePastedJson(schema, "こんにちは");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("JSONが見つかりません");
  });
});

describe("JSON Schema 付きプロンプト", () => {
  it("キャリア分析・書類解析のスキーマを JSON Schema にできる", () => {
    expect(JSON.parse(jsonSchemaText(careerAnalysisSchema))).toMatchObject({ type: "object" });
    expect(JSON.parse(jsonSchemaText(resumeExtractionSchema))).toMatchObject({ type: "object" });
  });
  it("指示・データ・出力形式を含む", () => {
    const prompt = buildJsonPrompt({ instructions: "指示", data: "データ", task: "作業", schema: z.object({ a: z.string() }) });
    expect(prompt).toContain("# あなたへの依頼\n指示");
    expect(prompt).toContain("# 参照するデータ\nデータ");
    expect(prompt).toContain('"a"');
  });
  it("キャリア分析の回答例（サンプル）を検証できる", () => {
    const r = parsePastedJson(careerAnalysisSchema, "```json\n" + JSON.stringify(SAMPLE_CAREER_ANALYSIS) + "\n```");
    expect(r.ok).toBe(true);
    expect(buildCareerAnalysisPrompt("<profile>x</profile>")).toContain("<profile>x</profile>");
  });
  it("書類のプロンプトは連絡先を伏せ字にする", () => {
    const { prompt, redactedCount } = buildResumePrompt("山田 電話 090-1234-5678 メール a@example.com");
    expect(prompt).not.toContain("090-1234-5678");
    expect(prompt).not.toContain("a@example.com");
    expect(redactedCount).toBe(2);
  });
});

describe("チャットのプロンプト", () => {
  it("指示・参照情報・直近の会話・今回の相談・要約の依頼を含む", () => {
    const prompt = buildChatPrompt({
      mode: "career",
      context: "<profile>年齢：32</profile>",
      history: [
        { role: "user", content: "前の質問" },
        { role: "assistant", content: "前の回答" },
      ],
      message: "今回の質問",
    });
    expect(prompt).toContain("<profile>年齢：32</profile>");
    expect(prompt).toContain("[本人]\n前の質問");
    expect(prompt).toContain("[AI]\n前の回答");
    expect(prompt.indexOf("# 今回の相談\n今回の質問")).toBeGreaterThan(prompt.indexOf("前の回答"));
    expect(prompt).toContain(SUMMARY_START);
    expect(prompt).toContain(SUMMARY_END);
  });
  it("外部AI向けは Web 検索の出典を求め、API 向けは Web 検索不可と伝える", () => {
    expect(systemInstructions("company", "prompt")).toContain("出典");
    expect(systemInstructions("company")).toContain("Web検索はできません");
    expect(systemInstructions("company", "prompt")).not.toContain("{{");
  });
});

describe("extractSummaryBlock", () => {
  it("回答と要約を分ける", () => {
    const r = extractSummaryBlock(`## 結論\n本文\n\n${SUMMARY_START}\n要約です\n${SUMMARY_END}\n`);
    expect(r).toEqual({ answer: "## 結論\n本文", summary: "要約です" });
  });
  it("太字・見出しになっていても認識する", () => {
    const r = extractSummaryBlock(`本文\n\n### **${SUMMARY_START}**\n要約\n**${SUMMARY_END}**`);
    expect(r).toEqual({ answer: "本文", summary: "要約" });
  });
  it("終わりの目印がなくても末尾までを要約とする", () => {
    expect(extractSummaryBlock(`本文\n${SUMMARY_START}\n要約`)).toEqual({ answer: "本文", summary: "要約" });
  });
  it("要約がなければ全文が回答", () => {
    expect(extractSummaryBlock("本文のみ")).toEqual({ answer: "本文のみ", summary: null });
  });
  it("プロンプトの例のままなら要約なし", () => {
    expect(extractSummaryBlock(`本文\n${SUMMARY_START}\n（ここに要約）\n${SUMMARY_END}`).summary).toBeNull();
  });
});
