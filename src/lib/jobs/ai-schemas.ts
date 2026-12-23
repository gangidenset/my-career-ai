import { z } from "zod";

/**
 * 求人・企業管理（Phase 4）で、任意のAIに JSON で返してもらう結果の形式。
 * プロンプトには JSON Schema として含め、貼り付けられた回答をこのスキーマで検証する。
 */

const salary = (label: string) => z.number().int().min(0).max(100000).nullable().describe(`${label}（万円・年額）。記載がなければ null`);

/** 求人票の解析（URLから取得した本文・貼り付けた本文） */
export const postingExtractionSchema = z.object({
  companyName: z.string().describe("企業名"),
  companyWebsite: z.string().nullable().describe("企業の公式サイトURL。記載がなければ null"),
  industry: z.string().nullable().describe("業界。記載や明確な手がかりがなければ null"),
  title: z.string().describe("求人タイトル・職種"),
  location: z.string().nullable().describe("勤務地"),
  employmentType: z.string().nullable().describe("雇用形態（例：正社員）"),
  remotePolicy: z.string().nullable().describe("リモートワークの可否・頻度"),
  salaryMin: salary("年収の下限"),
  salaryMax: salary("年収の上限"),
  requiredSkills: z.array(z.string()).describe("必須スキル・経験（求人票の記載どおり、1項目は短く）"),
  preferredSkills: z.array(z.string()).describe("歓迎スキル・経験"),
  description: z.string().nullable().describe("仕事内容・待遇などの要約（求人票の事実のみ、1500字以内）"),
});
export type PostingExtraction = z.infer<typeof postingExtractionSchema>;

/** AI求人検索の結果（仕様書5章の表示項目） */
export const jobSearchResultSchema = z.object({
  results: z
    .array(
      z.object({
        companyName: z.string(),
        title: z.string().describe("求人タイトル"),
        location: z.string().nullable(),
        salaryMin: salary("年収の下限"),
        salaryMax: salary("年収の上限"),
        url: z.string().describe("求人ページのURL（実際に確認したもの）"),
        source: z.string().describe("出典（掲載サイト名など）"),
        fetchedAt: z.string().describe("情報を確認した日時（ISO 8601。例：2026-12-23T10:00:00+09:00）"),
        fitScore: z.number().int().min(0).max(100).describe("本人の経歴・希望との適合度（0〜100）"),
        reason: z.string().describe("推薦理由（経歴・希望条件のどこに合うか）"),
      }),
    )
    .describe("見つかった求人（最大10件）。見つからなければ空配列"),
  note: z.string().nullable().describe("検索について伝えること（Web検索ができなかった等）。なければ null"),
});
export type JobSearchResult = z.infer<typeof jobSearchResultSchema>;

const skillCheck = z.object({
  skill: z.string(),
  status: z.enum(["満たしている", "一部満たしている", "不足", "判断できない"]),
  evidence: z.string().describe("本人の登録情報のどこから判断したか"),
});

/** 求人分析（仕様書 3-3「求人分析」） */
export const jobAnalysisSchema = z.object({
  summary: z.string().describe("分析の要約（2〜3文）"),
  matchScore: z.number().int().min(0).max(100).describe("経歴・希望条件との適合度（0〜100）"),
  requiredSkills: z.array(skillCheck).describe("必須スキルとの比較"),
  preferredSkills: z.array(skillCheck).describe("歓迎スキルとの比較"),
  salaryAndBenefits: z.object({
    assessment: z.string().describe("年収・待遇の確認（求人票の記載に基づく）"),
    comparedToDesired: z.string().describe("本人の希望年収・条件との比較"),
  }),
  pros: z.array(z.string()).describe("この求人のメリット"),
  cons: z.array(z.string()).describe("デメリット・懸念点"),
  priority: z.object({
    level: z.number().int().min(1).max(5).describe("応募優先度（5が最優先）"),
    reason: z.string(),
  }),
  questionsToAsk: z.array(z.string()).describe("応募前・面接で確認すべきこと"),
  nextActions: z.array(z.string()).describe("次にやること（優先順）"),
});
export type JobAnalysis = z.infer<typeof jobAnalysisSchema>;

/** 企業研究（仕様書 3-3「企業研究」） */
export const companyResearchSchema = z.object({
  overview: z.string().describe("企業概要"),
  business: z.string().describe("事業内容"),
  services: z.array(z.string()).describe("主なサービス・製品"),
  culture: z.string().describe("企業文化・働き方（公開情報から分かる範囲）"),
  consistencyWithPosting: z.string().describe("求人内容との整合性"),
  analysis: z.string().describe("公開情報に基づく企業分析（強み・リスク・転職先としての観点）"),
  industry: z.string().nullable().describe("業界"),
  sources: z
    .array(z.object({ title: z.string(), url: z.string() }))
    .describe("参照した公開情報（実際に確認したページ）。Web検索をしていなければ空配列"),
  caveats: z.string().describe("情報の限界（Web検索ができなかった・情報が古い可能性など）"),
});
export type CompanyResearch = z.infer<typeof companyResearchSchema>;

/** ai_analysis.content に保存する形式 */
export type StoredJobAnalysis = { version: 1; model: string; result: JobAnalysis };
export type StoredCompanyResearch = { version: 1; model: string; result: CompanyResearch };

export function readStoredJobAnalysis(value: unknown): StoredJobAnalysis | null {
  const parsed = z.object({ version: z.literal(1), model: z.string(), result: jobAnalysisSchema }).safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function readStoredCompanyResearch(value: unknown): StoredCompanyResearch | null {
  const parsed = z.object({ version: z.literal(1), model: z.string(), result: companyResearchSchema }).safeParse(value);
  return parsed.success ? parsed.data : null;
}
