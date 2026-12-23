"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isEmailAllowed, parseAllowedEmails } from "@/lib/env";
import { sanitizeNextPath } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error: string | null };

const loginSchema = z.object({
  email: z.email({ message: "メールアドレスの形式が正しくありません" }),
  password: z.string().min(1, { message: "パスワードを入力してください" }),
  next: z.string().optional(),
});

export async function signIn(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "入力内容を確認してください" };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "Supabaseが未設定です（デモモードではログインは不要です）" };
  }

  const allowed = parseAllowedEmails(process.env.ALLOWED_EMAILS);
  if (!isEmailAllowed(parsed.data.email, allowed)) {
    // 存在有無を推測されないよう、通常の認証失敗と同じメッセージを返す
    return { error: "メールアドレスまたはパスワードが正しくありません" };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    return { error: "メールアドレスまたはパスワードが正しくありません" };
  }

  redirect(sanitizeNextPath(parsed.data.next));
}

export async function signOut() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/login");
}
