import { describe, expect, it } from "vitest";
import { APPLICATION_STATUSES } from "@/lib/constants/application-status";
import * as sample from "@/lib/sample-data";

describe("サンプルデータ", () => {
  it("企業名はすべて架空であることが分かる表記を含む", () => {
    for (const app of sample.SAMPLE_APPLICATIONS) {
      expect(app.company.name).toMatch(/架空|サンプル/);
    }
    expect(sample.SAMPLE_PROFILE.fullName).toMatch(/サンプル/);
  });

  it("IDが重複しない", () => {
    const ids = sample.SAMPLE_APPLICATIONS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("ステータスが定義済みの値である", () => {
    const values: string[] = APPLICATION_STATUSES.map((s) => s.value);
    for (const app of sample.SAMPLE_APPLICATIONS) {
      expect(values).toContain(app.status);
    }
  });

  it("getSampleApplication", () => {
    expect(sample.getSampleApplication("app-1")?.id).toBe("app-1");
    expect(sample.getSampleApplication("nope")).toBeUndefined();
  });
});
