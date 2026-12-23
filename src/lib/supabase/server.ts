import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { cookies } from "next/headers";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";

/**
 * Server Component / Server Action / Route Handler 用のSupabaseクライアント。
 * Supabase未設定（デモモード）の場合は null を返す。
 */
export async function createClient() {
  if (!isSupabaseConfigured(publicEnv)) return null;

  const cookieStore = await cookies();

  return createServerClient<Database>(
    publicEnv.supabaseUrl,
    publicEnv.supabasePublishableKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Componentから呼ばれた場合はCookieを書き込めない。
            // セッション更新は proxy.ts 側で行うため無視してよい。
          }
        },
      },
    },
  );
}
