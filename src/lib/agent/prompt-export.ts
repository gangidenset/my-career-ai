import { buildJsonPrompt } from "@/lib/ai/prompt-export";
import { CAREER_ANALYSIS_SYSTEM_PROMPT, careerAnalysisSchema } from "@/lib/agent/career-analysis";
import type { HistoryMessage } from "@/lib/agent/context";
import { systemInstructions } from "@/lib/agent/prompts";
import { SUMMARY_END, SUMMARY_START } from "@/lib/agent/summary-block";
import type { AiMode } from "@/types/database";

export { extractSummaryBlock, SUMMARY_END, SUMMARY_START } from "@/lib/agent/summary-block";

/** AIチャット用：任意のAIに貼り付けるプロンプト */
export function buildChatPrompt({
  mode,
  context,
  history,
  message,
}: {
  mode: AiMode;
  context: string;
  history: HistoryMessage[];
  message: string;
}): string {
  const lines = [
    "# あなたへの指示",
    systemInstructions(mode, "prompt"),
    "",
    "# 参照情報（本人が登録した情報と、過去の相談の記録）",
    context,
  ];
  if (history.length > 0) {
    lines.push(
      "",
      "# これまでの会話（直近）",
      ...history.map((m) => `[${m.role === "user" ? "本人" : "AI"}]\n${m.content}`),
    );
  }
  lines.push(
    "",
    "# 今回の相談",
    message,
    "",
    "# 回答の最後に必ず付けること",
    `回答の最後に、この会話全体（参照情報の「この相談のこれまでの要約」と、上の会話・今回のやり取り）の要約を、次の形式で600文字以内で付けてください。`,
    "本人の状況・希望・決めたこと・AIの主な提案・未解決の課題を含めてください。この部分は本人のアプリが長期記憶として保存します。",
    "",
    SUMMARY_START,
    "（ここに要約）",
    SUMMARY_END,
  );
  return lines.join("\n");
}

/** キャリア分析用：結果を JSON で返してもらうプロンプト */
export function buildCareerAnalysisPrompt(context: string): string {
  return buildJsonPrompt({
    instructions: CAREER_ANALYSIS_SYSTEM_PROMPT,
    data: context,
    task: "上記の情報をもとに、私のキャリア分析をしてください。",
    schema: careerAnalysisSchema,
  });
}
