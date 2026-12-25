import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { logActivity } from "@/lib/data/activity";
import { buildUserDataExport, UserDataError } from "@/lib/data/user-data";
import { tokyoDate } from "@/lib/activity/dates";

/** 本人のデータをJSONファイルとしてダウンロードする */
export async function GET() {
  const ctx = await getAuthContext();
  if (ctx.mode === "demo") {
    return NextResponse.json({ error: "デモモードではエクスポートできません" }, { status: 404 });
  }

  const now = new Date();
  try {
    const data = await buildUserDataExport(ctx.supabase, now);
    await logActivity(ctx.supabase, { action: "data.exported", summary: "データをエクスポート" });
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="my-career-ai-${tokyoDate(now)}.json"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("export failed:", error instanceof UserDataError ? error.table : (error as Error)?.name);
    return NextResponse.json({ error: "エクスポートに失敗しました。時間をおいて再度お試しください" }, { status: 500 });
  }
}
