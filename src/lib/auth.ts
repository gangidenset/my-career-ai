import "server-only";

import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isEmailAllowed, parseAllowedEmails } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type AppSession =
  | { mode: "demo" }
  | { mode: "authenticated"; user: { id: string; email: string | null } };

/**
 * 現在のセッションを取得する（Data Access Layer）。
 * - Supabase未設定：デモモード
 * - 未ログイン、または許可されていないメールアドレス：/login へリダイレクト
 */
export async function requireSession(): Promise<AppSession> {
  // 認証が必要なページは常にリクエスト時に描画する（静的生成・キャッシュさせない）
  await connection();

  const supabase = await createClient();
  if (!supabase) return { mode: "demo" };

  // getUser() はSupabase Authサーバーに問い合わせてユーザーを検証する
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const allowed = parseAllowedEmails(process.env.ALLOWED_EMAILS);
  if (!isEmailAllowed(user.email, allowed)) {
    await supabase.auth.signOut();
    redirect("/login?error=not_allowed");
  }

  return {
    mode: "authenticated",
    user: { id: user.id, email: user.email ?? null },
  };
}
