import { describe, expect, it } from "vitest";
import {
  basicInfoSchema,
  careerSchema,
  dateToYearMonth,
  formDataToObject,
  preferencesSchema,
  skillSchema,
  splitList,
  yearMonthToDate,
} from "@/lib/validation/profile";

describe("splitList", () => {
  it("読点・カンマ・改行で分割し、空白除去と重複除去を行う", () => {
    expect(splitList("Webエンジニア、 テックリード ,PM\nWebエンジニア\n\n")).toEqual([
      "Webエンジニア",
      "テックリード",
      "PM",
    ]);
  });
  it("文字列以外は空配列", () => {
    expect(splitList(undefined)).toEqual([]);
    expect(splitList(3)).toEqual([]);
  });
});

describe("basicInfoSchema", () => {
  it("空文字は null として扱う", () => {
    expect(basicInfoSchema.parse({ fullName: " ", age: "", location: "" })).toEqual({
      fullName: null,
      age: null,
      location: null,
    });
  });
  it("年齢は数値に変換し、範囲を検証する", () => {
    expect(basicInfoSchema.parse({ fullName: "山田", age: "32", location: "東京都" }).age).toBe(32);
    expect(basicInfoSchema.safeParse({ age: "200" }).success).toBe(false);
    expect(basicInfoSchema.safeParse({ age: "abc" }).success).toBe(false);
    expect(basicInfoSchema.safeParse({ age: "30.5" }).success).toBe(false);
  });
  it("長すぎる入力を拒否する", () => {
    expect(basicInfoSchema.safeParse({ fullName: "あ".repeat(101) }).success).toBe(false);
  });
});

// フォームは常に全項目を送信する
const emptyPreferences = {
  desiredJobTypes: "",
  desiredLocations: "",
  desiredSalaryMin: "",
  desiredSalaryMax: "",
  jobChangeReason: "",
  priorities: "",
};

describe("preferencesSchema", () => {
  it("リスト・年収を変換する", () => {
    const v = preferencesSchema.parse({
      desiredJobTypes: "Webエンジニア、PM",
      desiredLocations: "",
      desiredSalaryMin: "600",
      desiredSalaryMax: "800",
      jobChangeReason: "",
      priorities: "年収\nリモート",
    });
    expect(v).toEqual({
      desiredJobTypes: ["Webエンジニア", "PM"],
      desiredLocations: [],
      desiredSalaryMin: 600,
      desiredSalaryMax: 800,
      jobChangeReason: null,
      priorities: ["年収", "リモート"],
    });
  });
  it("下限が上限を超えるとエラー（上限の欄に表示）", () => {
    const r = preferencesSchema.safeParse({ ...emptyPreferences, desiredSalaryMin: "900", desiredSalaryMax: "800" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["desiredSalaryMax"]);
  });
  it("項目数の上限", () => {
    const many = Array.from({ length: 21 }, (_, i) => `職種${i}`).join("、");
    expect(preferencesSchema.safeParse({ ...emptyPreferences, desiredJobTypes: many }).success).toBe(false);
  });
});

describe("careerSchema", () => {
  const base = { id: "", kind: "work", organization: "架空株式会社", title: "", startDate: "2020-04", endDate: "", description: "" };

  it("新規（id空）・在籍中チェックボックス", () => {
    const v = careerSchema.parse({ ...base, isCurrent: "on" });
    expect(v.id).toBeNull();
    expect(v.isCurrent).toBe(true);
    expect(v.endDate).toBeNull();
  });
  it("学歴フォームのように送信されない項目（業務内容）は null", () => {
    const v = careerSchema.parse({ id: "", kind: "education", organization: "サンプル大学", title: "", startDate: "2012-04", endDate: "2016-03" });
    expect(v).toMatchObject({ description: null, isCurrent: false, endDate: "2016-03" });
  });
  it("会社名は必須", () => {
    expect(careerSchema.safeParse({ ...base, organization: " " }).success).toBe(false);
  });
  it("在籍中なのに終了年月がある・終了が開始より前はエラー", () => {
    expect(careerSchema.safeParse({ ...base, isCurrent: "on", endDate: "2021-01" }).success).toBe(false);
    expect(careerSchema.safeParse({ ...base, endDate: "2019-12" }).success).toBe(false);
  });
  it("年月の形式・IDの形式を検証", () => {
    expect(careerSchema.safeParse({ ...base, startDate: "2020-13" }).success).toBe(false);
    expect(careerSchema.safeParse({ ...base, id: "not-a-uuid" }).success).toBe(false);
  });
});

describe("skillSchema", () => {
  it("経験年数は0.5年単位", () => {
    expect(skillSchema.parse({ id: "", category: "skill", name: "TypeScript", level: "4", years: "2.5" })).toMatchObject({ level: 4, years: 2.5 });
    expect(skillSchema.safeParse({ id: "", category: "skill", name: "TS", years: "2.3" }).success).toBe(false);
  });
  it("種類は skill / certification のみ", () => {
    expect(skillSchema.safeParse({ id: "", category: "other", name: "x" }).success).toBe(false);
  });
});

describe("年月の変換", () => {
  it("YYYY-MM ⇔ DBのdate", () => {
    expect(yearMonthToDate("2020-04")).toBe("2020-04-01");
    expect(yearMonthToDate(null)).toBeNull();
    expect(dateToYearMonth("2020-04-01")).toBe("2020-04");
    expect(dateToYearMonth(null)).toBeNull();
  });
});

describe("formDataToObject", () => {
  it("Server Action の内部キーを除外し、同名キーは配列にする", () => {
    const fd = new FormData();
    fd.append("$ACTION_ID_abc", "");
    fd.append("name", "TS");
    fd.append("tag", "a");
    fd.append("tag", "b");
    expect(formDataToObject(fd)).toEqual({ name: "TS", tag: ["a", "b"] });
  });
});
