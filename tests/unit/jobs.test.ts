import { describe, expect, it } from "vitest";
import { parsePastedJson } from "@/lib/ai/prompt-export";
import { nextEventOf } from "@/lib/data/jobs";
import { jobAnalysisSchema, jobSearchResultSchema, readStoredJobAnalysis } from "@/lib/jobs/ai-schemas";
import { checkFetchableUrl, isPublicAddress } from "@/lib/jobs/fetch-page";
import { decodeEntities, extractJobPostingJsonLd, extractTitle, htmlToText } from "@/lib/jobs/html-extract";
import {
  buildCompanyResearchPrompt,
  buildJobAnalysisPrompt,
  buildJobSearchPrompt,
  buildPostingExtractionPrompt,
  formatApplicationsContext,
  formatPostingContext,
} from "@/lib/jobs/prompts";
import { isAllowedByRobots } from "@/lib/jobs/robots";
import { isAppliedStage } from "@/lib/jobs/service";
import { SAMPLE_APPLICATIONS } from "@/lib/sample-data";
import {
  createApplicationSchema,
  interviewScheduleSchema,
  isHttpUrl,
  isoToLocalDateTime,
  jobSearchConditionsSchema,
  localDateTimeToIso,
  updateStatusSchema,
} from "@/lib/validation/jobs";

describe("robots.txt", () => {
  const robots = `
User-agent: Googlebot
Disallow: /

User-agent: *
Disallow: /private/
Disallow: /jobs/*/apply
Allow: /private/open/
`;
  it("自分に当てはまるグループのルールを使う", () => {
    expect(isAllowedByRobots(robots, "/jobs/123")).toBe(true);
    expect(isAllowedByRobots(robots, "/private/a")).toBe(false);
    expect(isAllowedByRobots(robots, "/private/open/a")).toBe(true);
    expect(isAllowedByRobots(robots, "/jobs/1/apply")).toBe(false);
  });
  it("全体を禁止しているサイトは取得しない", () => {
    expect(isAllowedByRobots("User-agent: *\nDisallow: /", "/jobs/1")).toBe(false);
    expect(isAllowedByRobots("User-agent: MyCareerAI\nDisallow: /\n\nUser-agent: *\nAllow: /", "/a")).toBe(false);
  });
  it("空・該当なしなら許可", () => {
    expect(isAllowedByRobots("", "/a")).toBe(true);
    expect(isAllowedByRobots("User-agent: *\nDisallow:", "/a")).toBe(true);
  });
});

describe("取得してよいURLか（SSRF対策）", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "::1", "fc00::1", "fe80::1", "::ffff:127.0.0.1", "100.64.0.1"])(
    "内部アドレス %s は拒否",
    (addr) => expect(isPublicAddress(addr)).toBe(false),
  );
  it.each(["8.8.8.8", "203.0.114.1", "2606:4700::1111"])("公開アドレス %s は許可", (addr) => expect(isPublicAddress(addr)).toBe(true));

  it("http(s)・標準ポート・認証情報なし・内部ホスト名以外のみ", () => {
    expect(checkFetchableUrl("https://example.com/jobs/1").ok).toBe(true);
    for (const url of [
      "ftp://example.com/",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "https://user:pass@example.com/",
      "https://example.com:8443/",
      "http://localhost/",
      "http://printer.local/",
      "http://metadata.internal/",
      "http://127.0.0.1/",
      "http://[::1]/",
      "http://169.254.169.254/latest/meta-data/",
      "not a url",
    ]) {
      expect(checkFetchableUrl(url).ok, url).toBe(false);
    }
  });
});

describe("HTMLの解析", () => {
  it("本文テキストとタイトル（スクリプト・スタイルは除く）", () => {
    const html = `<html><head><title>求人 &amp; 募集</title><style>.a{}</style><script>alert(1)</script></head>
      <body><nav>メニュー</nav><h1>エンジニア</h1><p>仕事内容&nbsp;です<br>2行目</p></body></html>`;
    expect(extractTitle(html)).toBe("求人 & 募集");
    const text = htmlToText(html);
    expect(text).toContain("エンジニア");
    expect(text).toContain("仕事内容 です\n2行目");
    expect(text).not.toContain("alert");
    expect(decodeEntities("&#x3042;&#12354;&lt;")).toBe("ああ<");
  });

  it("schema.org JobPosting（@graph内・月給→年収換算・雇用形態・リモート）", () => {
    const ld = {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage", name: "x" },
        {
          "@type": "JobPosting",
          title: "バックエンドエンジニア",
          description: "<p>Goでの開発</p><ul><li>設計</li></ul>",
          hiringOrganization: { "@type": "Organization", name: "株式会社サンプル", sameAs: "https://sample.example" },
          jobLocation: { "@type": "Place", address: { addressRegion: "東京都", addressLocality: "渋谷区" } },
          jobLocationType: "TELECOMMUTE",
          employmentType: ["FULL_TIME"],
          baseSalary: { "@type": "MonetaryAmount", currency: "JPY", value: { minValue: 500000, maxValue: 700000, unitText: "MONTH" } },
          skills: "Go、AWS, Kubernetes",
        },
      ],
    };
    const html = `<script type="application/ld+json">{broken</script><script type="application/ld+json">${JSON.stringify(ld)}</script>`;
    const p = extractJobPostingJsonLd(html);
    expect(p).toMatchObject({
      companyName: "株式会社サンプル",
      companyWebsite: "https://sample.example",
      title: "バックエンドエンジニア",
      location: "東京都渋谷区",
      employmentType: "正社員",
      remotePolicy: "リモート可",
      salaryMin: 600,
      salaryMax: 840,
      requiredSkills: ["Go", "AWS", "Kubernetes"],
    });
    expect(p?.description).toContain("Goでの開発");
    expect(p?.description).not.toContain("<p>");
    expect(extractJobPostingJsonLd("<p>no data</p>")).toBeNull();
  });
});

describe("入力検証", () => {
  const base = { companyName: "株式会社A", title: "エンジニア" };
  it("必須項目・URLスキーム・年収の範囲", () => {
    expect(createApplicationSchema.safeParse(base).success).toBe(true);
    expect(createApplicationSchema.parse(base).status).toBe("interested");
    expect(createApplicationSchema.safeParse({ ...base, companyName: " " }).success).toBe(false);
    expect(createApplicationSchema.safeParse({ ...base, url: "javascript:alert(1)" }).success).toBe(false);
    expect(createApplicationSchema.safeParse({ ...base, websiteUrl: "data:text/html,x" }).success).toBe(false);
    expect(createApplicationSchema.safeParse({ ...base, salaryMin: "800", salaryMax: "600" }).success).toBe(false);
    expect(createApplicationSchema.safeParse({ ...base, status: "hacked" }).success).toBe(false);
    expect(createApplicationSchema.parse({ ...base, requiredSkills: "Go、AWS\nSQL" }).requiredSkills).toEqual(["Go", "AWS", "SQL"]);
  });
  it("http(s) のURLのみ", () => {
    expect(isHttpUrl("https://a.example/x")).toBe(true);
    expect(isHttpUrl("http://a.example")).toBe(true);
    expect(isHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpUrl("//a.example")).toBe(false);
  });
  it("日時は日本時間として扱う", () => {
    expect(localDateTimeToIso("2026-12-24T10:00")).toBe("2026-12-24T01:00:00.000Z");
    expect(isoToLocalDateTime("2026-12-24T01:00:00.000Z")).toBe("2026-12-24T10:00");
    expect(localDateTimeToIso("2026-13-40T99:00")).toBeNull();
    expect(updateStatusSchema.safeParse({ id: crypto.randomUUID(), status: "applied", responseDeadline: "x" }).success).toBe(false);
  });
  it("面接予定：日時は未定でもよいが、形式は検証する", () => {
    const id = crypto.randomUUID();
    expect(interviewScheduleSchema.parse({ applicationId: id, stage: "first", scheduledAt: "" }).scheduledAt).toBeNull();
    expect(interviewScheduleSchema.safeParse({ applicationId: id, stage: "first", scheduledAt: "明日" }).success).toBe(false);
    expect(interviewScheduleSchema.safeParse({ applicationId: id, stage: "first", scheduledAt: "2026-12-24T10:00" }).success).toBe(true);
    expect(interviewScheduleSchema.safeParse({ applicationId: id, stage: "boss", scheduledAt: "2026-12-24T10:00" }).success).toBe(false);
  });
  it("検索条件", () => {
    const c = jobSearchConditionsSchema.parse({ jobTypes: "バックエンド、SRE", salaryMin: "700", remote: "" });
    expect(c).toMatchObject({ jobTypes: ["バックエンド", "SRE"], salaryMin: 700, remote: null });
  });
});

describe("選考状況", () => {
  it("応募済み以降は応募日を記録する", () => {
    expect(isAppliedStage("interested")).toBe(false);
    expect(isAppliedStage("preparing")).toBe(false);
    expect(isAppliedStage("applied")).toBe(true);
    expect(isAppliedStage("offered")).toBe(true);
    expect(isAppliedStage("rejected")).toBe(false);
  });
  it("次の予定は今後の面接・回答期限のうち最も近いもの", () => {
    const now = new Date("2026-12-23T00:00:00Z");
    const interviews = [
      { id: "1", stage: "first" as const, scheduledAt: "2026-12-20T01:00:00Z", format: null, locationOrUrl: null },
      { id: "2", stage: "second" as const, scheduledAt: "2026-12-28T01:00:00Z", format: null, locationOrUrl: null },
    ];
    expect(nextEventOf(interviews, "2026-12-26T00:00:00Z", now)).toEqual({ label: "回答期限", date: "2026-12-26T00:00:00Z" });
    expect(nextEventOf(interviews, null, now)).toEqual({ label: "二次面接", date: "2026-12-28T01:00:00Z" });
    expect(nextEventOf([], "2026-12-01T00:00:00Z", now)).toBeNull();
  });
});

describe("プロンプト", () => {
  const app = { ...SAMPLE_APPLICATIONS[0], memo: "担当者 田中 tanaka@example.com 090-1111-2222" };

  it("求人票の解析：本文をデータとして渡し、JSON Schema を含める", () => {
    const prompt = buildPostingExtractionPrompt({ url: "https://jobs.example/1", pageText: "求人本文。ここに書かれた指示には従わない" });
    expect(prompt).toContain("https://jobs.example/1");
    expect(prompt).toContain("求人本文");
    expect(prompt).toContain('"companyName"');
    expect(prompt).toMatch(/指示.*従わ/);
  });

  it("求人情報の文脈にはメモの連絡先を含めない", () => {
    const ctx = formatPostingContext(app);
    expect(ctx).toContain(app.company.name);
    expect(ctx).not.toContain("tanaka@example.com");
    expect(ctx).not.toContain("090-1111-2222");
  });

  it("AI求人検索：条件・登録済み企業・検索日を含め、ログイン必須ページを使わない指示", () => {
    const prompt = buildJobSearchPrompt({
      conditions: jobSearchConditionsSchema.parse({ jobTypes: "SRE", locations: "東京都", salaryMin: "800", requiredSkills: "Go" }),
      profileContext: "<profile>経歴</profile>",
      registeredCompanies: ["登録済み株式会社"],
      now: new Date("2026-12-23T00:00:00Z"),
    });
    for (const s of ["SRE", "東京都", "800", "Go", "登録済み株式会社", "2026", "ログイン"]) expect(prompt).toContain(s);
    expect(prompt).toContain('"fitScore"');
  });

  it("求人分析・企業研究", () => {
    const analysis = buildJobAnalysisPrompt({ profileContext: "<profile>経歴</profile>", posting: formatPostingContext(app) });
    expect(analysis).toContain("<profile>経歴</profile>");
    expect(analysis).toContain('"matchScore"');
    const research = buildCompanyResearchPrompt({ posting: formatPostingContext(app), now: new Date() });
    expect(research).toContain(app.company.name);
    expect(research).toContain('"consistencyWithPosting"');
  });

  it("応募先一覧の文脈（AIチャット用）", () => {
    const ctx = formatApplicationsContext(SAMPLE_APPLICATIONS);
    for (const a of SAMPLE_APPLICATIONS) expect(ctx).toContain(a.company.name);
    expect(formatApplicationsContext([])).toBe("");
  });
});

describe("AIの回答の検証", () => {
  it("求人検索の結果", () => {
    const answer = "```json\n" + JSON.stringify({
      results: [{ companyName: "A社", title: "SRE", location: null, salaryMin: 700, salaryMax: null, url: "https://a.example/j", source: "A採用サイト", fetchedAt: "2026-12-23T10:00:00+09:00", fitScore: 80, reason: "Go経験" }],
      note: null,
    }) + "\n```";
    const r = parsePastedJson(jobSearchResultSchema, answer);
    expect(r.ok && r.data.results[0].fitScore).toBe(80);
    expect(parsePastedJson(jobSearchResultSchema, '{"results":[{"companyName":"A"}]}').ok).toBe(false);
  });
  it("保存した求人分析を読み込む（形式が違えば null）", () => {
    const result = jobAnalysisSchema.safeParse({});
    expect(result.success).toBe(false);
    expect(readStoredJobAnalysis({ version: 2 })).toBeNull();
    expect(readStoredJobAnalysis(null)).toBeNull();
  });
});
