import { describe, expect, it } from "vitest";
import { bigrams, relevanceScore, selectRelevant } from "@/lib/agent/relevance";

describe("関連する過去の相談の選択", () => {
  it("2-gram（記号・空白・全角半角の違いを無視）", () => {
    expect([...bigrams("年収 アップ！")]).toEqual(["年収", "収ア", "アッ", "ップ"]);
    expect(bigrams("Ａ").size).toBe(0);
  });

  it("関連度：質問の語がどれだけ含まれるか", () => {
    expect(relevanceScore("年収アップ", "年収アップの方向性を相談した")).toBe(1);
    expect(relevanceScore("年収アップ", "面接対策の想定質問")).toBe(0);
    expect(relevanceScore("", "何か")).toBe(0);
  });

  it("関連の高いもの＋直近のものを選ぶ（重複なし・新しい順）", () => {
    const items = [
      { id: "a", text: "年収アップの方向性について", updatedAt: "2026-12-01T00:00:00Z" },
      { id: "b", text: "面接の想定質問", updatedAt: "2026-12-20T00:00:00Z" },
      { id: "c", text: "書類の書き方", updatedAt: "2026-12-22T00:00:00Z" },
      { id: "d", text: "企業比較", updatedAt: "2026-11-01T00:00:00Z" },
    ];
    expect(selectRelevant("年収を上げたい。年収アップの方法は？", items, { relevantLimit: 1, recentLimit: 2 }).map((i) => i.id)).toEqual(["c", "b", "a"]);
    expect(selectRelevant("無関係な話題", items, { relevantLimit: 3, recentLimit: 1 }).map((i) => i.id)).toEqual(["c"]);
    expect(selectRelevant("x", [])).toEqual([]);
  });
});
