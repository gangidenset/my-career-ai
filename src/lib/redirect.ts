/**
 * ログイン後の遷移先を検証する（オープンリダイレクト対策）。
 * アプリ内の相対パスのみ許可し、それ以外はホームに戻す。
 */
export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next) return "/";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/";
  }
  if (next === "/login" || next.startsWith("/login/") || next.startsWith("/login?")) {
    return "/";
  }
  return next;
}
