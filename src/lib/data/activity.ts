import "server-only";

import type { AppSupabaseClient } from "@/lib/auth";
import type { Json } from "@/types/database";

/**
 * 活動履歴を記録する。記録に失敗しても本来の操作は失敗させない。
 * summary に個人情報（本文・連絡先など）を含めないこと。
 */
export async function logActivity(
  supabase: AppSupabaseClient,
  entry: {
    action: string;
    entityType?: string;
    entityId?: string;
    summary: string;
    metadata?: Json;
  },
): Promise<void> {
  const { error } = await supabase.from("activity_logs").insert({
    action: entry.action,
    entity_type: entry.entityType ?? null,
    entity_id: entry.entityId ?? null,
    summary: entry.summary,
    metadata: entry.metadata ?? null,
  });
  if (error) console.error("activity log failed:", error.code);
}
