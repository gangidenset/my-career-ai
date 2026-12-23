import { describe, expect, it } from "vitest";
import { isNavActive, NAV_ITEMS } from "@/components/layout/nav-items";
import { isPublicPath } from "@/lib/supabase/proxy";

describe("ナビゲーション", () => {
  it("基本画面4つを持ち、AI転職エージェントを中心機能として強調する", () => {
    expect(NAV_ITEMS.map((i) => i.href)).toEqual(["/", "/agent", "/jobs", "/profile"]);
    expect(NAV_ITEMS.filter((i) => i.primary).map((i) => i.href)).toEqual(["/agent"]);
  });

  it("アクティブ判定", () => {
    expect(isNavActive("/", "/")).toBe(true);
    expect(isNavActive("/jobs", "/")).toBe(false);
    expect(isNavActive("/jobs/app-1", "/jobs")).toBe(true);
    expect(isNavActive("/jobsearch", "/jobs")).toBe(false);
    // 活動管理はホームに含める
    expect(isNavActive("/activity/tasks", "/")).toBe(true);
    expect(isNavActive("/activityx", "/")).toBe(false);
  });
});

describe("認証不要パス", () => {
  it("/login のみ公開", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/jobs")).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
  });
});
