import { describe, expect, it } from "vitest";
import { formatFileSize, formatSalaryRange, formatYearMonth } from "@/lib/format";

describe("format", () => {
  it("年収レンジ", () => {
    expect(formatSalaryRange(600, 800)).toBe("600〜800万円");
    expect(formatSalaryRange(600, null)).toBe("600万円〜");
    expect(formatSalaryRange(null, 800)).toBe("〜800万円");
    expect(formatSalaryRange(null, null)).toBe("未設定");
  });

  it("年月", () => {
    expect(formatYearMonth("2020-04")).toBe("2020年4月");
    expect(formatYearMonth(null)).toBe("現在");
  });

  it("ファイルサイズ", () => {
    expect(formatFileSize(500)).toBe("500 B");
    expect(formatFileSize(245_000)).toBe("239 KB");
    expect(formatFileSize(3 * 1024 * 1024)).toBe("3.0 MB");
  });
});
