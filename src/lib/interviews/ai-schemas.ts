import { z } from "zod";

/** 想定質問と回答例 */
export const questionsAnswerSchema = z.object({
  questions: z
    .array(
      z.object({
        category: z.string().describe("分類（例：経歴、志望動機、技術、逆質問）"),
        question: z.string().describe("想定される質問"),
        intent: z.string().describe("面接官がこの質問で確かめたいこと"),
        answerExample: z.string().describe("本人の経歴に基づく回答例（話し言葉、1分程度）"),
        tips: z.string().describe("回答のポイント・注意点"),
      }),
    )
    .describe("想定質問（8〜12問）"),
});
export type QuestionsAnswer = z.infer<typeof questionsAnswerSchema>;

/** 模擬面接の評価 */
export const mockEvaluationSchema = z.object({
  overallScore: z.number().int().min(0).max(100).describe("総合評価（0〜100）"),
  summary: z.string().describe("全体の講評（2〜4文）"),
  items: z
    .array(
      z.object({
        question: z.string(),
        score: z.number().int().min(0).max(100),
        evaluation: z.string().describe("良かった点・足りない点"),
        improvements: z.array(z.string()).describe("改善ポイント"),
        improvedAnswer: z.string().describe("本人の回答を活かした改善例"),
      }),
    )
    .describe("質問ごとの評価（回答した質問すべて）"),
  nextFocus: z.array(z.string()).describe("次の練習で重点的に取り組むこと"),
});
export type MockEvaluation = z.infer<typeof mockEvaluationSchema>;

/** 面接後の振り返り */
export const reflectionAnswerSchema = z.object({
  summary: z.string().describe("面接の振り返りの要約（2〜3文）"),
  goodPoints: z.array(z.string()).describe("良かった点"),
  improvements: z.array(z.string()).describe("改善点（具体的に）"),
  nextPreparation: z.array(z.string()).describe("次の選考に向けて準備すること"),
  likelyNextQuestions: z.array(z.string()).describe("次の面接で深掘りされそうな質問"),
});
export type ReflectionAnswer = z.infer<typeof reflectionAnswerSchema>;

/** ai_analysis（analysis_type = 'interview'）に保存する形式 */
export type StoredInterviewAnalysis =
  | {
      version: 1;
      kind: "mock";
      model: string;
      interviewId: string;
      answers: { question: string; answer: string }[];
      result: MockEvaluation;
    }
  | { version: 1; kind: "reflection"; model: string; interviewId: string; result: ReflectionAnswer }
  | { version: 1; kind: "questions"; model: string; interviewId: string; result: QuestionsAnswer };

const mockStored = z.object({
  version: z.literal(1),
  kind: z.literal("mock"),
  model: z.string(),
  interviewId: z.string(),
  answers: z.array(z.object({ question: z.string(), answer: z.string() })),
  result: mockEvaluationSchema,
});
const reflectionStored = z.object({
  version: z.literal(1),
  kind: z.literal("reflection"),
  model: z.string(),
  interviewId: z.string(),
  result: reflectionAnswerSchema,
});

const questionsStored = z.object({
  version: z.literal(1),
  kind: z.literal("questions"),
  model: z.string(),
  interviewId: z.string(),
  result: questionsAnswerSchema,
});

export function readStoredInterviewAnalysis(value: unknown): StoredInterviewAnalysis | null {
  const parsed = z.union([mockStored, reflectionStored, questionsStored]).safeParse(value);
  return parsed.success ? parsed.data : null;
}
