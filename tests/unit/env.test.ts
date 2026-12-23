import { describe, expect, it } from "vitest";
import {
  isEmailAllowed,
  isSupabaseConfigured,
  parseAllowedEmails,
  parsePublicEnv,
} from "@/lib/env";

describe("parsePublicEnv / isSupabaseConfigured", () => {
  it("未設定ならデモモード（未接続）", () => {
    const env = parsePublicEnv({});
    expect(isSupabaseConfigured(env)).toBe(false);
  });

  it("空文字は未設定として扱う", () => {
    const env = parsePublicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "  ",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
    });
    expect(isSupabaseConfigured(env)).toBe(false);
  });

  it("URLとキーがそろえば接続済み", () => {
    const env = parsePublicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    });
    expect(isSupabaseConfigured(env)).toBe(true);
  });

  it("片方だけでは接続しない", () => {
    const env = parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co" });
    expect(isSupabaseConfigured(env)).toBe(false);
  });

  it("URLの形式が不正ならエラー", () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "not-a-url" })).toThrow();
  });
});

describe("ALLOWED_EMAILS", () => {
  it("空なら制限なし", () => {
    expect(parseAllowedEmails(undefined)).toBeNull();
    expect(parseAllowedEmails(" , ")).toBeNull();
    expect(isEmailAllowed("a@example.com", null)).toBe(true);
  });

  it("カンマ区切り・大文字小文字・空白を正規化する", () => {
    const allowed = parseAllowedEmails(" Me@Example.com , other@example.com ");
    expect(allowed).toEqual(["me@example.com", "other@example.com"]);
    expect(isEmailAllowed("ME@example.com", allowed)).toBe(true);
    expect(isEmailAllowed("stranger@example.com", allowed)).toBe(false);
    expect(isEmailAllowed(null, allowed)).toBe(false);
  });
});
