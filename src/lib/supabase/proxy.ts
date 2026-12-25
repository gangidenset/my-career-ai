import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isEmailAllowed, isSupabaseConfigured, parseAllowedEmails, publicEnv } from "@/lib/env";

/** ログインなしでアクセスできるパス */
export const PUBLIC_PATHS = ["/login"] as const;

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

/**
 * リクエストごとにSupabaseのセッションを更新し、未ログインならログイン画面へ誘導する。
 * ここでの判定は「楽観的チェック」であり、最終的なアクセス制御は
 * サーバー側の認証確認（src/lib/auth.ts）とSupabase RLSで行う。
 */
export async function updateSession(request: NextRequest) {
  // デモモード：Supabase未設定なら認証を行わない（サンプルデータのみ表示）
  if (!isSupabaseConfigured(publicEnv)) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    publicEnv.supabaseUrl,
    publicEnv.supabasePublishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // getClaims() はJWTの署名を検証し、必要に応じてトークンを更新する
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);
  const { pathname } = request.nextUrl;

  if (!isLoggedIn && !isPublicPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (isLoggedIn && pathname === "/login") {
    // ログイン画面では、Supabase Auth に問い合わせて本当に有効なログインかを確認する。
    // 別の端末でログアウトした後などは、署名は正しくても無効なログイン情報が残ることがあり、
    // 見た目だけで判定すると「ログイン画面 ⇄ ホーム」を繰り返して開けなくなるため。
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const allowed = parseAllowedEmails(process.env.ALLOWED_EMAILS);
    if (user && isEmailAllowed(user.email, allowed)) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      url.search = "";
      return NextResponse.redirect(url);
    }
    // 無効・許可外のログイン情報はこの端末から消して、ログイン画面を表示する
    await supabase.auth.signOut({ scope: "local" });
    return response;
  }

  return response;
}
