"use server";

import { revalidatePath } from "next/cache";
import { getWritableContext } from "@/lib/action-context";
import { DELETE_CONFIRM_TEXT } from "@/lib/constants/data-management";
import { deleteAllUserData, USER_DATA_TABLE_LABELS } from "@/lib/data/user-data";

export type DeleteAllDataResult = { ok: true; message: string } | { ok: false; error: string };

/** 本人のデータとファイルをすべて削除する（確認の文字を入力したときだけ） */
export async function deleteAllData(confirmText: string): Promise<DeleteAllDataResult> {
  const ctx = await getWritableContext();
  if (!ctx.ok) return ctx;
  if (typeof confirmText !== "string" || confirmText.trim() !== DELETE_CONFIRM_TEXT) {
    return { ok: false, error: `確認のため「${DELETE_CONFIRM_TEXT}」と入力してください` };
  }

  const result = await deleteAllUserData(ctx.supabase, ctx.user.id);
  if (!result.ok) {
    const where = result.failedAt === "storage" ? "書類ファイル" : USER_DATA_TABLE_LABELS[result.failedAt];
    return {
      ok: false,
      error: `「${where}」の削除に失敗しました。一部のデータが残っている可能性があります。もう一度お試しください`,
    };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "すべてのデータを削除しました" };
}
