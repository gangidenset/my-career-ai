import { describe, expect, it } from "vitest";
import {
  extractResume,
  readStoredExtraction,
  ResumeExtractionError,
} from "@/lib/ai/resume-extraction";
import { fakeAnthropic, SAMPLE_EXTRACTION } from "../support/fake-anthropic";

describe("extractResume", () => {
  it("連絡先を伏せ字にして送信し、結果を保存形式で返す", async () => {
    const { client, calls } = fakeAnthropic();
    const stored = await extractResume(client, "山田 太郎\ntaro@example.com\n090-1234-5678\n架空ソフトウェア", "claude-opus-5-6");

    expect(stored).toMatchObject({ version: 1, model: "claude-opus-5-6", redactedCount: 2, result: SAMPLE_EXTRACTION });
    const params = calls[0].params as { messages: { content: string }[]; model: string; fallbacks: unknown; output_config: { effort: string } };
    const sent = params.messages[0].content;
    expect(sent).toContain("山田 太郎");
    expect(sent).not.toContain("taro@example.com");
    expect(sent).not.toContain("090-1234-5678");
    expect(params.model).toBe("claude-opus-5-6");
    expect(params.fallbacks).toBe("default");
    expect(params.output_config.effort).toBe("medium");
  });

  it.each([
    ["refusal", /解析を行えません/],
    ["max_tokens", /長すぎる/],
    ["schema_enforcement_failed", /読み取れません/],
  ])("stop_reason=%s はエラーにする（結果を使わない）", async (stop_reason, message) => {
    const { client } = fakeAnthropic({ stop_reason });
    await expect(extractResume(client, "text", "m")).rejects.toThrow(ResumeExtractionError);
    await expect(extractResume(client, "text", "m")).rejects.toThrow(message);
  });

  it("出力が空ならエラー", async () => {
    const { client } = fakeAnthropic({ parsed_output: null });
    await expect(extractResume(client, "text", "m")).rejects.toThrow(ResumeExtractionError);
  });
});

describe("readStoredExtraction", () => {
  it("正しい形式のみ読み出す", () => {
    const stored = { version: 1, model: "m", parsedAt: "2026-12-23T00:00:00Z", redactedCount: 0, result: SAMPLE_EXTRACTION };
    expect(readStoredExtraction(stored)).toEqual(stored);
    expect(readStoredExtraction(null)).toBeNull();
    expect(readStoredExtraction({ ...stored, version: 2 })).toBeNull();
    expect(readStoredExtraction({ ...stored, result: { profile: {} } })).toBeNull();
  });
});
