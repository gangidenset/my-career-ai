import { z } from "zod";

/** 書類作成：AIに JSON で返してもらう形式 */
export const draftAnswerSchema = z.object({
  title: z.string().max(200).describe("書類の見出し（例：自己PR（〇〇株式会社向け））"),
  content: z.string().min(1).max(30000).describe("本文（そのまま使える文章。Markdownの見出し・箇条書きは可）"),
  points: z.array(z.string()).describe("この文章で強調した点・工夫した点（3〜5個）"),
  missingInfo: z.array(z.string()).describe("より良くするために本人に確認したいこと。推測で補った箇所があれば必ず書く"),
});
export type DraftAnswer = z.infer<typeof draftAnswerSchema>;

/** 書類の改善 */
export const improveAnswerSchema = z.object({
  content: z.string().min(1).max(30000).describe("改善後の本文（全文）"),
  changes: z.array(z.string()).describe("主な変更点と理由"),
  missingInfo: z.array(z.string()).describe("本人に確認したいこと"),
});
export type ImproveAnswer = z.infer<typeof improveAnswerSchema>;
