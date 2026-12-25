import "server-only";

import type { AppSupabaseClient } from "@/lib/auth";
import type { Database } from "@/types/database";

type TableName = keyof Database["public"]["Tables"];

/**
 * 本人のデータを持つテーブル。
 * 一括削除は参照される側より先に参照する側を消すため、この順番で処理する。
 */
export const USER_DATA_TABLES = [
  "activity_logs",
  "document_versions",
  "ai_messages",
  "ai_analysis",
  "interviews",
  "tasks",
  "applications",
  "job_postings",
  "ai_conversations",
  "companies",
  "career_histories",
  "skills",
  "documents",
  "profiles",
] as const satisfies readonly TableName[];

export type UserDataTable = (typeof USER_DATA_TABLES)[number];

/** エクスポートで表示する日本語名（JSONのキーは英語のテーブル名のまま） */
export const USER_DATA_TABLE_LABELS: Record<UserDataTable, string> = {
  profiles: "プロフィール",
  career_histories: "職歴・学歴",
  skills: "スキル・資格",
  documents: "書類（ファイル情報・抽出テキスト）",
  companies: "企業",
  job_postings: "求人",
  applications: "応募・選考状況",
  interviews: "面接",
  ai_conversations: "AI相談の会話",
  ai_messages: "AI相談のメッセージ",
  ai_analysis: "AIの分析・提案・面接対策",
  tasks: "タスク",
  activity_logs: "活動履歴",
  document_versions: "作成した書類（志望動機・自己PRなど）",
};

const PAGE_SIZE = 1000;
const keyOf = (table: UserDataTable) => (table === "profiles" ? "user_id" : "id");

export class UserDataError extends Error {
  constructor(readonly table: UserDataTable) {
    super(`failed: ${table}`);
  }
}

/** 1テーブル分の行をすべて取得する（Supabase は1回に最大1000行のため分けて取得） */
async function selectAll(supabase: AppSupabaseClient, table: UserDataTable): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .order(keyOf(table), { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new UserDataError(table);
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export type UserDataExport = {
  app: "My Career AI";
  formatVersion: 1;
  exportedAt: string;
  note: string;
  counts: Record<UserDataTable, number>;
  tables: Record<UserDataTable, Record<string, unknown>[]>;
};

/** 本人のデータをすべてJSONにまとめる（RLSにより本人の行だけが取得される） */
export async function buildUserDataExport(supabase: AppSupabaseClient, now: Date): Promise<UserDataExport> {
  const entries = await Promise.all(
    USER_DATA_TABLES.map(async (table) => [table, await selectAll(supabase, table)] as const),
  );
  const tables = Object.fromEntries(entries) as UserDataExport["tables"];
  const counts = Object.fromEntries(entries.map(([t, rows]) => [t, rows.length])) as UserDataExport["counts"];
  return {
    app: "My Career AI",
    formatVersion: 1,
    exportedAt: now.toISOString(),
    note: "アップロードした書類ファイル本体は含まれません。必要なファイルは「プロフィール・書類」から個別にダウンロードしてください。",
    counts,
    tables,
  };
}

export type DeleteAllResult = { ok: true; deletedFiles: number } | { ok: false; failedAt: UserDataTable | "storage" };

/**
 * 本人のデータとアップロードしたファイルをすべて削除する。
 * ファイルを先に消し（失敗したらデータは残す）、その後テーブルを順に削除する。
 * 途中で失敗しても、もう一度実行すれば残りを削除できる。
 */
export async function deleteAllUserData(supabase: AppSupabaseClient, userId: string): Promise<DeleteAllResult> {
  let documents: Record<string, unknown>[];
  try {
    documents = await selectAll(supabase, "documents");
  } catch {
    return { ok: false, failedAt: "documents" };
  }
  const paths = documents
    .map((d) => d.storage_path)
    .filter((p): p is string => typeof p === "string" && p.startsWith(`${userId}/`));
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from("documents").remove(paths.slice(i, i + 100));
    if (error) return { ok: false, failedAt: "storage" };
  }

  for (const table of USER_DATA_TABLES) {
    // RLSで本人の行だけが対象になるが、念のため user_id でも絞る
    const { error } = await supabase.from(table).delete().eq("user_id", userId);
    if (error) return { ok: false, failedAt: table };
  }
  return { ok: true, deletedFiles: paths.length };
}
