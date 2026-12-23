import { z } from "zod";

/** AIによる次の行動提案（任意のAIの回答） */
export const suggestionsAnswerSchema = z.object({
  suggestions: z
    .array(
      z.object({
        priority: z.enum(["high", "medium", "low"]).describe("優先度（high：期限が近い・選考に直結、medium、low）"),
        title: z.string().min(1).max(100).describe("次にやること（行動の形で、40字程度）"),
        reason: z.string().max(400).describe("そう提案する理由（データのどこから判断したか。1〜2文）"),
        dueDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable()
          .describe("いつまでにやるとよいか（YYYY-MM-DD）。特になければ null"),
        relatedCompany: z.string().max(200).nullable().describe("関係する応募先の会社名（<applications> の表記のまま）。なければ null"),
      }),
    )
    .min(1)
    .max(7)
    .describe("優先度の高い順に3〜5件"),
});
export type SuggestionsAnswer = z.infer<typeof suggestionsAnswerSchema>;

export type StoredSuggestion = SuggestionsAnswer["suggestions"][number] & { applicationId: string | null };

/** ai_analysis.content（analysis_type = 'suggestion'）に保存する形 */
export type StoredSuggestions = {
  version: 1;
  model: string;
  basedOn: string; // 提案の基準日（YYYY-MM-DD）
  items: StoredSuggestion[];
};

const storedSchema = z.object({
  version: z.literal(1),
  model: z.string(),
  basedOn: z.string(),
  items: z.array(
    suggestionsAnswerSchema.shape.suggestions.element.extend({ applicationId: z.string().nullable() }),
  ),
});

export function readStoredSuggestions(content: unknown): StoredSuggestions | null {
  const parsed = storedSchema.safeParse(content);
  return parsed.success ? parsed.data : null;
}
