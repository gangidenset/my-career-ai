"use client";

import { createBrowserClient } from "@supabase/ssr";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";

/** ブラウザ用Supabaseクライアント（Publishable keyのみ使用。RLSで保護される） */
export function createClient() {
  if (!isSupabaseConfigured(publicEnv)) {
    throw new Error("Supabaseが設定されていません（.env.local を確認してください）");
  }
  return createBrowserClient(
    publicEnv.supabaseUrl,
    publicEnv.supabasePublishableKey,
  );
}
