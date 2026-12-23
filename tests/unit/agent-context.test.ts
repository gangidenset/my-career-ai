import { describe, expect, it } from "vitest";
import { buildAgentContext, buildMessageHistory, formatProfileContext } from "@/lib/agent/context";
import { SAMPLE_PROFILE_BUNDLE } from "@/lib/sample-data";
import { SAMPLE_CAREER_ANALYSIS } from "../support/fake-agent-anthropic";

const bundle = {
  ...SAMPLE_PROFILE_BUNDLE,
  profile: {
    ...SAMPLE_PROFILE_BUNDLE.profile,
    fullName: "山田 太郎（サンプル）",
    jobChangeReason: "連絡先 taro@example.com 090-1234-5678 まで",
  },
};

describe("AIに渡すプロフィール", () => {
  it("氏名は送らず、連絡先は伏せ字にする", () => {
    const text = formatProfileContext(bundle);
    expect(text).not.toContain("山田");
    expect(text).not.toContain("taro@example.com");
    expect(text).not.toContain("090-1234-5678");
    expect(text).toContain("[メールアドレス]");
  });

  it("職歴・スキル・希望条件を含める", () => {
    const text = formatProfileContext(bundle);
    expect(text).toContain("架空ソフトウェア株式会社");
    expect(text).toContain("## 技術スキル");
    expect(text).toContain("希望年収");
    expect(text).toMatch(/〜現在/);
  });

  it("未登録の項目はそう明記する", () => {
    const text = formatProfileContext({
      profile: { ...bundle.profile, age: null, location: null, desiredJobTypes: [], jobChangeReason: null },
      careers: [],
      skills: [],
    });
    expect(text).toContain("年齢：未登録");
    expect(text).toContain("## 職歴\n- 未登録");
  });

  it("記憶（前回の分析・過去の相談の要約・本人のコメント）を含める", () => {
    const text = buildAgentContext({
      bundle,
      analysis: { createdAt: "2026-12-01T00:00:00Z", result: SAMPLE_CAREER_ANALYSIS as never, userRating: 4, userFeedback: "マネジメントは5名です" },
      pastConversations: [{ id: "1", title: "年収の相談", summary: "年収800万円を目標にすると決めた", updatedAt: "2026-12-10T00:00:00Z" }],
      currentSummary: null,
    });
    expect(text).toMatch(/<profile>[\s\S]*<\/profile>\n\n<memory>/);
    expect(text).toContain("前回のキャリア分析（2026-12-01）");
    expect(text).toContain("本人のコメント・修正：マネジメントは5名です");
    expect(text).toContain("年収800万円を目標にすると決めた");
  });

  it("記憶がなければ <memory> を付けない", () => {
    expect(buildAgentContext({ bundle, analysis: null, pastConversations: [], currentSummary: null })).not.toContain("<memory>");
  });
});

describe("会話履歴", () => {
  it("直近N件だけ送り、先頭を user にし、同じ役割の連続は結合する", () => {
    const messages = [
      { role: "user" as const, content: "1" },
      { role: "assistant" as const, content: "2" },
      { role: "user" as const, content: "3" },
      { role: "user" as const, content: "4（前の回答が中断）" },
      { role: "assistant" as const, content: "5" },
    ];
    expect(buildMessageHistory(messages, 4)).toEqual([
      { role: "user", content: "3\n\n4（前の回答が中断）" },
      { role: "assistant", content: "5" },
    ]);
  });

  it("連絡先を伏せ字にする", () => {
    expect(buildMessageHistory([{ role: "user", content: "メールは a@example.com です" }])[0].content).toBe("メールは [メールアドレス] です");
  });
});
