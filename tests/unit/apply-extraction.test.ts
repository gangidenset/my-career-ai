import { describe, expect, it } from "vitest";
import { applyExtractionSchema, planExtractionApply } from "@/lib/documents/apply-extraction";

const DOC = "11111111-1111-4111-8111-111111111111";

function input(overrides: Record<string, unknown> = {}) {
  return applyExtractionSchema.parse({
    documentId: DOC,
    profile: {},
    careers: [],
    skills: [],
    ...overrides,
  });
}

describe("applyExtractionSchema", () => {
  it("想定外のプロフィール項目は拒否する", () => {
    expect(applyExtractionSchema.safeParse({ documentId: DOC, profile: { email: "x" }, careers: [], skills: [] }).success).toBe(false);
  });
  it("職歴の検証ルール（会社名必須など）を適用する", () => {
    const r = applyExtractionSchema.safeParse({
      documentId: DOC,
      profile: {},
      careers: [{ id: "", kind: "work", organization: "", isCurrent: false }],
      skills: [],
    });
    expect(r.success).toBe(false);
  });
});

describe("planExtractionApply", () => {
  it("選んだ基本情報だけを反映する", () => {
    expect(planExtractionApply(input({ profile: { location: "東京都" } }), []).profile).toEqual({ location: "東京都" });
    expect(planExtractionApply(input(), []).profile).toBeNull();
  });

  it("職歴：在籍中は終了年月を空にし、DBの日付形式に変換", () => {
    const plan = planExtractionApply(
      input({
        careers: [
          { id: "", kind: "work", organization: "架空株式会社", title: "エンジニア", startDate: "2020-04", endDate: "", isCurrent: true, description: "" },
        ],
      }),
      [],
    );
    expect(plan.careers).toEqual([
      { kind: "work", organization: "架空株式会社", title: "エンジニア", start_date: "2020-04-01", end_date: null, is_current: true, description: null },
    ]);
  });

  it("スキル：登録済み・入力内の重複を除外（大文字小文字・空白を無視）", () => {
    const plan = planExtractionApply(
      input({
        skills: [
          { id: "", category: "skill", name: "TypeScript", level: "", years: "5" },
          { id: "", category: "skill", name: "React", level: "", years: "" },
          { id: "", category: "skill", name: "react ", level: "", years: "" },
          { id: "", category: "certification", name: "応用情報技術者", level: "", years: "" },
        ],
      }),
      ["typescript"],
    );
    expect(plan.skills.map((s) => s.name)).toEqual(["React", "応用情報技術者"]);
    expect(plan.skippedSkills).toEqual(["TypeScript", "react"]);
    expect(plan.skills[1]).toMatchObject({ category: "certification", years_of_experience: null, level: null });
  });
});
