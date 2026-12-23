import type Anthropic from "@anthropic-ai/sdk";

export type FakeAgentOptions = {
  /** ストリーミングで返すテキストの断片 */
  chunks?: string[];
  stopReason?: string;
  /** stream の途中で投げる例外 */
  streamError?: Error;
  /** messages.parse（要約・キャリア分析）が返す構造化出力 */
  parsed?: unknown;
  parseStopReason?: string;
};

export type RecordedCall = { kind: "stream" | "parse"; params: Record<string, unknown> };

/** Claude API の代替（実際のAPIは呼ばない）。呼び出し内容を記録する */
export function fakeAgentAnthropic(options: FakeAgentOptions = {}): { client: Anthropic; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const chunks = options.chunks ?? ["こんにちは。", "**強み**は設計力です。"];
  const client = {
    beta: {
      messages: {
        stream: (params: Record<string, unknown>) => {
          calls.push({ kind: "stream", params });
          const text = chunks.join("");
          return {
            async *[Symbol.asyncIterator]() {
              yield { type: "message_start" };
              for (const [i, chunk] of chunks.entries()) {
                if (options.streamError && i === 1) throw options.streamError;
                yield { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: chunk } };
              }
            },
            finalMessage: async () => ({
              model: "claude-opus-5-6",
              stop_reason: options.stopReason ?? "end_turn",
              content: [
                { type: "thinking", thinking: "", signature: "x" },
                { type: "text", text },
              ],
              usage: { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 800 },
            }),
          };
        },
        parse: async (params: Record<string, unknown>) => {
          calls.push({ kind: "parse", params });
          return {
            model: "claude-opus-5-6",
            stop_reason: options.parseStopReason ?? "end_turn",
            parsed_output: options.parsed ?? { summary: "本人は年収アップとリモート勤務を希望。設計力が強み。" },
          };
        },
      },
    },
  } as unknown as Anthropic;
  return { client, calls };
}

export const SAMPLE_CAREER_ANALYSIS = {
  summary: "Web開発の実務経験が豊富で、設計からリリースまで担えるエンジニアです。",
  careerReview: "受託開発から自社サービスへ移り、担当範囲が広がっています。",
  skillInventory: [{ name: "TypeScript", level: "応用", evidence: "5年の実務経験" }],
  strengths: [{ title: "設計力", detail: "要件整理から設計まで担当" }],
  weaknesses: [{ title: "マネジメント経験", detail: "人数が少ない", improvement: "小規模チームのリードを担う" }],
  marketValue: { salaryMin: 650, salaryMax: 800, rationale: "経験年数と技術スタックから", caveats: "一般的な相場に基づく参考値" },
  suitableRoles: [{ role: "テックリード", fit: "high", reason: "設計経験" }],
  salaryUpDirections: [{ title: "上流工程", detail: "設計・技術選定の実績を作る" }],
  roadmap: [{ period: "今後3か月", goal: "職務経歴書の整備", actions: ["実績の数値化"] }],
  nextActions: ["職務経歴書を更新する"],
  missingInfo: [],
};
