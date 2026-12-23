import type Anthropic from "@anthropic-ai/sdk";
import type { ResumeExtraction } from "@/lib/ai/resume-extraction";

export const SAMPLE_EXTRACTION: ResumeExtraction = {
  profile: { full_name: "山田 太郎", age: 32, location: "東京都" },
  careers: [
    {
      kind: "work",
      organization: "架空ソフトウェア株式会社",
      title: "Webエンジニア",
      start_date: "2020-04",
      end_date: null,
      is_current: true,
      description: "SaaSの開発",
    },
    {
      kind: "education",
      organization: "サンプル大学",
      title: "工学部",
      start_date: "2012-04",
      end_date: "2016-03",
      is_current: false,
      description: null,
    },
  ],
  skills: [
    { category: "skill", name: "TypeScript", years: 5 },
    { category: "certification", name: "応用情報技術者", years: null },
  ],
};

export type FakeCall = { params: Record<string, unknown> };

/** Claude API の代わりに固定の応答を返すクライアント（実際のAPIは呼ばない） */
export function fakeAnthropic(
  response: Partial<{ stop_reason: string; parsed_output: ResumeExtraction | null; model: string }> = {},
): { client: Anthropic; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  const client = {
    beta: {
      messages: {
        parse: async (params: Record<string, unknown>) => {
          calls.push({ params });
          return {
            model: "claude-opus-5-6",
            stop_reason: "end_turn",
            parsed_output: SAMPLE_EXTRACTION,
            ...response,
          };
        },
      },
    },
  } as unknown as Anthropic;
  return { client, calls };
}
