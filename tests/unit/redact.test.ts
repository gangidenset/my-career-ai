import { describe, expect, it } from "vitest";
import { redactContactInfo } from "@/lib/ai/redact";

describe("redactContactInfo（AI送信前の連絡先の伏せ字化）", () => {
  it("メール・電話・郵便番号・URLを伏せる", () => {
    const input = [
      "氏名 山田 太郎",
      "メール taro.yamada@example.com",
      "携帯 090-1234-5678 / 自宅 03-1234-5678 / +81 90 1234 5678",
      "〒150-0001 東京都渋谷区神宮前1-2-3",
      "GitHub https://github.com/example",
    ].join("\n");
    const { text, redactedCount } = redactContactInfo(input);
    expect(text).not.toMatch(/example\.com|1234-5678|150-0001|github\.com/);
    expect(text).toContain("[メールアドレス]");
    expect(text).toContain("[電話番号]");
    expect(text).toContain("[郵便番号]");
    expect(text).toContain("[URL]");
    expect(text).toContain("山田 太郎");
    // 電話番号は一部だけでなく全体が伏せられる
    expect(text).toContain("携帯 [電話番号] / 自宅 [電話番号] / [電話番号]");
    expect(text).toContain("[郵便番号] 東京都渋谷区");
    expect(redactedCount).toBe(6); // メール1・電話3・郵便番号1・URL1
  });

  it("経歴の年月・年数などは伏せない", () => {
    const input = "2016年4月〜2020-03 受託開発 / 2020-04〜現在 / 経験年数 5年 / TOEIC 780点 / 従業員 1200名";
    expect(redactContactInfo(input)).toEqual({ text: input, redactedCount: 0 });
  });
});
