import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // 静的ファイル・画像を除くすべてのパスで実行
  matcher: [
    // manifest.webmanifest はログイン前（ホーム画面への追加時）にも読み込まれるため除く
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
