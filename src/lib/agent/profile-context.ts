import "server-only";

import { buildAgentContext } from "@/lib/agent/context";
import type { AppSupabaseClient } from "@/lib/auth";
import { listCareerAnalyses } from "@/lib/data/agent";
import { getProfileBundle } from "@/lib/data/profile";

/** 求人分析・書類作成・面接対策のプロンプトに渡す本人の情報（プロフィール＋前回のキャリア分析と本人のコメント） */
export async function profileContextWithAnalysis(supabase: AppSupabaseClient): Promise<string> {
  const [bundle, analyses] = await Promise.all([getProfileBundle(supabase), listCareerAnalyses(supabase, 1)]);
  const latest = analyses[0];
  return buildAgentContext({
    bundle,
    analysis: latest
      ? { createdAt: latest.createdAt, result: latest.analysis.result, userRating: latest.userRating, userFeedback: latest.userFeedback }
      : null,
    pastConversations: [],
    currentSummary: null,
  });
}
