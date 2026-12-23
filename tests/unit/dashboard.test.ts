import { describe, expect, it } from "vitest";
import { computeDashboardStats, countByStage } from "@/lib/dashboard";
import { SAMPLE_APPLICATIONS } from "@/lib/sample-data";
import type { Application } from "@/types/domain";

const base = SAMPLE_APPLICATIONS[0];
const make = (overrides: Partial<Application>): Application => ({ ...base, ...overrides });

describe("computeDashboardStats", () => {
  it("空なら全て0", () => {
    expect(computeDashboardStats([])).toEqual({
      registered: 0,
      applied: 0,
      inProgress: 0,
      upcomingInterviews: 0,
      offered: 0,
    });
  });

  it("ステータスと予定から集計する", () => {
    const now = new Date("2026-12-23T00:00:00+09:00");
    const apps = [
      make({ id: "a", status: "interested", nextEvent: null }),
      make({ id: "b", status: "screening", nextEvent: null }),
      make({ id: "c", status: "interview_1", nextEvent: { label: "一次面接", date: "2026-12-24T10:00:00+09:00" } }),
      make({ id: "d", status: "interview_2", nextEvent: { label: "二次面接", date: "2026-12-01T10:00:00+09:00" } }),
      make({ id: "e", status: "offered", nextEvent: { label: "内定回答期限", date: "2027-01-08T00:00:00+09:00" } }),
      make({ id: "f", status: "rejected", nextEvent: null }),
    ];
    expect(computeDashboardStats(apps, now)).toEqual({
      registered: 6,
      applied: 5,
      inProgress: 3,
      upcomingInterviews: 1, // 過去の面接・面接以外の予定は数えない
      offered: 1,
    });
  });
});

describe("countByStage", () => {
  it("全段階を返し、合計が件数と一致する", () => {
    const result = countByStage(SAMPLE_APPLICATIONS);
    expect(result.map((r) => r.stage)).toEqual(["before", "in_progress", "offered", "closed"]);
    expect(result.reduce((sum, r) => sum + r.count, 0)).toBe(SAMPLE_APPLICATIONS.length);
  });
});
