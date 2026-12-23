import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { getDocumentRow } from "@/lib/data/profile";
import { idSchema } from "@/lib/validation/profile";

/**
 * 書類ファイルのダウンロード。
 * 本人確認後、有効期限60秒の署名付きURLへリダイレクトする（バケットは非公開）。
 */
export async function GET(_request: Request, { params }: RouteContext<"/profile/documents/[id]/download">) {
  const ctx = await getAuthContext();
  if (ctx.mode === "demo") {
    return NextResponse.json({ error: "デモモードではダウンロードできません" }, { status: 404 });
  }

  const { id } = await params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const doc = await getDocumentRow(ctx.supabase, parsedId.data);
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data, error } = await ctx.supabase.storage
    .from("documents")
    .createSignedUrl(doc.storage_path, 60, { download: doc.file_name });
  if (error || !data) return NextResponse.json({ error: "ファイルを取得できませんでした" }, { status: 500 });

  const response = NextResponse.redirect(data.signedUrl, 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
