/**
 * Route Handler 用のCSRF対策。
 * - JSON以外のContent-Typeを拒否する（他サイトのフォームからは application/json を送れない）
 * - Origin ヘッダーがある場合は、自サイトと一致することを確認する
 */
export function isTrustedJsonRequest(request: Request): boolean {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) return false;

  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
