import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  APPLICATION_STATUSES,
  getStatusMeta,
  hasApplied,
  isStatusStage,
} from "@/lib/constants/application-status";

describe("選考ステータス", () => {
  it("仕様書の10ステータスを定義順に持つ", () => {
    expect(APPLICATION_STATUSES.map((s) => s.label)).toEqual([
      "気になる求人",
      "応募準備中",
      "応募済み",
      "書類選考中",
      "一次面接",
      "二次面接",
      "最終面接",
      "内定",
      "辞退",
      "不採用",
    ]);
  });

  it("DBの enum application_status と値が一致する", () => {
    const sql = readFileSync("supabase/migrations/20261223000000_initial_schema.sql", "utf8");
    const enumBody = sql.match(/create type public\.application_status as enum \(([\s\S]*?)\);/)?.[1];
    const dbValues = [...(enumBody ?? "").matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1]);
    expect(dbValues).toEqual(APPLICATION_STATUSES.map((s) => s.value));
  });

  it("応募済み判定", () => {
    expect(hasApplied("interested")).toBe(false);
    expect(hasApplied("preparing")).toBe(false);
    expect(hasApplied("applied")).toBe(true);
    expect(hasApplied("offered")).toBe(true);
    expect(hasApplied("rejected")).toBe(true);
  });

  it("getStatusMeta / isStatusStage", () => {
    expect(getStatusMeta("interview_final").stage).toBe("in_progress");
    expect(isStatusStage("closed")).toBe(true);
    expect(isStatusStage("unknown")).toBe(false);
    expect(isStatusStage(undefined)).toBe(false);
  });
});
