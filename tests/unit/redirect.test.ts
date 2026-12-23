import { describe, expect, it } from "vitest";
import { sanitizeNextPath } from "@/lib/redirect";

describe("sanitizeNextPath（オープンリダイレクト対策）", () => {
  it.each([
    [undefined, "/"],
    ["", "/"],
    ["/jobs", "/jobs"],
    ["/jobs/app-1?tab=memo", "/jobs/app-1?tab=memo"],
    ["https://evil.example.com", "/"],
    ["//evil.example.com", "/"],
    ["/\\evil.example.com", "/"],
    ["javascript:alert(1)", "/"],
    ["/login", "/"],
    ["/login?next=/jobs", "/"],
  ])("%s → %s", (input, expected) => {
    expect(sanitizeNextPath(input)).toBe(expected);
  });
});
