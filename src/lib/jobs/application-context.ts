import "server-only";

import { redactContactInfo } from "@/lib/ai/redact";
import type { AppSupabaseClient } from "@/lib/auth";
import { type ApplicationDetail, getApplicationDetail } from "@/lib/data/jobs";
import { formatPostingContext } from "@/lib/jobs/prompts";

/** 応募先の求人情報と企業研究の要点（書類作成・面接対策のプロンプト用）。見つからなければ null */
export async function loadApplicationContext(
  supabase: AppSupabaseClient,
  applicationId: string,
): Promise<{ app: ApplicationDetail; posting: string; research: string | null } | null> {
  const app = await getApplicationDetail(supabase, applicationId);
  if (!app) return null;
  const r = app.companyResearch?.stored.result;
  const research = r
    ? redactContactInfo(
        [`- 企業概要：${r.overview}`, `- 事業内容：${r.business}`, `- 主なサービス：${r.services.join("、")}`, `- 企業文化：${r.culture}`, `- 求人との整合性：${r.consistencyWithPosting}`].join("\n"),
      ).text
    : null;
  return { app, posting: formatPostingContext(app), research };
}
