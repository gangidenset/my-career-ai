import "server-only";

import { type AppSupabaseClient, type AuthenticatedUser, getAuthContext } from "@/lib/auth";

export type WritableContext =
  | { ok: true; supabase: AppSupabaseClient; user: AuthenticatedUser }
  | { ok: false; error: string };

/**
 * データを書き込む Server Action の共通前処理。
 * 未ログインは getAuthContext 内で /login にリダイレクトされる。
 * デモモード（Supabase未設定）では書き込みを拒否する。
 */
export async function getWritableContext(): Promise<WritableContext> {
  const ctx = await getAuthContext();
  if (ctx.mode === "demo") {
    return {
      ok: false,
      error: "デモモードではデータを保存できません（Supabaseを設定してください）",
    };
  }
  return { ok: true, supabase: ctx.supabase, user: ctx.user };
}
