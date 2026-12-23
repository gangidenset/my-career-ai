import { z } from "zod";
import { idSchema, optionalText } from "@/lib/validation/profile";

export const INTERVIEW_LIMITS = { questions: 20, text: 4000, reflection: 10000, asked: 30 } as const;

const text = (label: string, max: number = INTERVIEW_LIMITS.text) =>
  z.string().trim().max(max, { message: `${label}は${max}文字以内にしてください` });

/** 想定質問（interviews.questions の1件） */
export const prepQuestionSchema = z.object({
  id: z.string().min(1).max(64),
  category: text("分類", 100),
  question: text("質問", 1000).min(1, { message: "質問を入力してください" }),
  intent: text("質問の意図"),
  answerExample: text("回答例"),
  tips: text("ポイント"),
  myAnswer: text("自分の回答"),
});
export type PrepQuestion = z.infer<typeof prepQuestionSchema>;
export const prepQuestionsSchema = z.array(prepQuestionSchema).max(INTERVIEW_LIMITS.questions);

/** 実際の面接で聞かれた質問と回答（interviews.answers の1件） */
export const askedQuestionSchema = z.object({
  question: text("質問", 1000),
  answer: text("回答"),
});
export type AskedQuestion = z.infer<typeof askedQuestionSchema>;

/** 自分の回答（想定質問への練習用の回答）を保存 */
export const myAnswerSchema = z.object({
  interviewId: idSchema,
  questionId: z.string().min(1).max(64),
  myAnswer: text("自分の回答"),
});

/** 面接後の記録 */
export const interviewRecordSchema = z.object({
  interviewId: idSchema,
  asked: z
    .array(askedQuestionSchema)
    .max(INTERVIEW_LIMITS.asked, { message: `質問は${INTERVIEW_LIMITS.asked}件までです` })
    .transform((items) => items.filter((i) => i.question || i.answer)),
  reflection: optionalText(INTERVIEW_LIMITS.reflection),
  result: z.enum(["pending", "passed", "failed"], { message: "結果を選択してください" }),
});
export type InterviewRecordInput = z.infer<typeof interviewRecordSchema>;

/** 模擬面接の回答（評価用） */
export const mockAnswersSchema = z.object({
  interviewId: idSchema,
  answers: z
    .array(z.object({ question: text("質問", 1000).min(1), answer: text("回答") }))
    .min(1, { message: "1問以上回答してください" })
    .max(INTERVIEW_LIMITS.questions)
    .refine((items) => items.some((i) => i.answer), { message: "1問以上回答してください" }),
});

export const INTERVIEW_RESULTS = [
  { value: "pending", label: "結果待ち" },
  { value: "passed", label: "通過" },
  { value: "failed", label: "見送り" },
] as const;

/** DBに保存されている JSON を安全に読む（形式が違う項目は捨てる） */
export function readPrepQuestions(value: unknown): PrepQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const parsed = prepQuestionSchema.safeParse(v);
    return parsed.success ? [parsed.data] : [];
  });
}
export function readAskedQuestions(value: unknown): AskedQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const parsed = askedQuestionSchema.safeParse(v);
    return parsed.success ? [parsed.data] : [];
  });
}
