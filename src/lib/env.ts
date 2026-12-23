import { z } from "zod";

/**
 * 公開してよい環境変数（ブラウザに埋め込まれる）。
 * NEXT_PUBLIC_ の値はビルド時に文字列として埋め込まれるため、
 * process.env.NEXT_PUBLIC_XXX をそのまま参照する必要がある。
 */
const publicEnvSchema = z.object({
  supabaseUrl: z.url().optional(),
  supabasePublishableKey: z.string().min(1).optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

/** 空文字は未設定として扱う */
function emptyToUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function parsePublicEnv(raw: {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
}): PublicEnv {
  const result = publicEnvSchema.safeParse({
    supabaseUrl: emptyToUndefined(raw.NEXT_PUBLIC_SUPABASE_URL),
    supabasePublishableKey: emptyToUndefined(
      raw.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
  });
  if (!result.success) {
    throw new Error(
      `環境変数の形式が正しくありません: ${result.error.issues
        .map((issue) => issue.path.join("."))
        .join(", ")}`,
    );
  }
  return result.data;
}

export const publicEnv: PublicEnv = parsePublicEnv({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});

/** Supabase接続情報がそろっているか。未設定ならデモモードで動作する。 */
export function isSupabaseConfigured(env: PublicEnv = publicEnv): env is {
  supabaseUrl: string;
  supabasePublishableKey: string;
} {
  return Boolean(env.supabaseUrl && env.supabasePublishableKey);
}

/**
 * ALLOWED_EMAILS（カンマ区切り）を解析する。
 * 空の場合は null（＝制限なし）を返す。
 */
export function parseAllowedEmails(raw: string | undefined): string[] | null {
  const emails = (raw ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return emails.length > 0 ? emails : null;
}

export function isEmailAllowed(
  email: string | null | undefined,
  allowed: string[] | null,
): boolean {
  if (allowed === null) return true;
  if (!email) return false;
  return allowed.includes(email.trim().toLowerCase());
}
