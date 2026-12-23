import "server-only";

import type { AppSupabaseClient } from "@/lib/auth";
import { DataAccessError } from "@/lib/data/profile";
import type { DocType, DocumentVersionRow } from "@/types/database";

export type DraftVersion = {
  id: string;
  version: number;
  content: string;
  changeNote: string | null;
  createdBy: "user" | "ai";
  isFinal: boolean;
  createdAt: string;
};

export type DraftSummary = {
  groupId: string;
  docType: DocType;
  title: string | null;
  applicationId: string | null;
  companyName: string | null;
  latestVersion: number;
  versionCount: number;
  finalVersion: number | null;
  updatedAt: string;
};

export type DraftDetail = DraftSummary & { documentId: string | null; versions: DraftVersion[] };

const toVersion = (r: DocumentVersionRow): DraftVersion => ({
  id: r.id,
  version: r.version,
  content: r.content,
  changeNote: r.change_note,
  createdBy: r.created_by,
  isFinal: r.is_final,
  createdAt: r.created_at,
});

async function companyNames(supabase: AppSupabaseClient, applicationIds: string[]): Promise<Map<string, string>> {
  if (applicationIds.length === 0) return new Map();
  const { data: apps } = await supabase.from("applications").select("id, company_id").in("id", applicationIds);
  const companyIds = [...new Set((apps ?? []).map((a) => a.company_id))];
  if (companyIds.length === 0) return new Map();
  const { data: companies } = await supabase.from("companies").select("id, name").in("id", companyIds);
  const byId = new Map((companies ?? []).map((c) => [c.id, c.name]));
  return new Map((apps ?? []).map((a) => [a.id, byId.get(a.company_id) ?? ""]));
}

/** 版の一覧（新しい順）を書類ごとにまとめる */
function summarize(rows: DocumentVersionRow[], names: Map<string, string>): DraftSummary[] {
  const groups = new Map<string, DocumentVersionRow[]>();
  for (const r of rows) groups.set(r.group_id, [...(groups.get(r.group_id) ?? []), r]);
  return [...groups.values()]
    .map((versions) => {
      const latest = versions.reduce((a, b) => (b.version > a.version ? b : a));
      const final = versions.find((v) => v.is_final);
      return {
        groupId: latest.group_id,
        docType: latest.doc_type,
        title: latest.title ?? versions.find((v) => v.title)?.title ?? null,
        applicationId: latest.application_id,
        companyName: latest.application_id ? (names.get(latest.application_id) ?? null) : null,
        latestVersion: latest.version,
        versionCount: versions.length,
        finalVersion: final?.version ?? null,
        updatedAt: latest.created_at,
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** 作成した書類の一覧（応募先で絞り込み可） */
export async function listDrafts(supabase: AppSupabaseClient, options: { applicationId?: string } = {}): Promise<DraftSummary[]> {
  let query = supabase
    .from("document_versions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (options.applicationId) query = query.eq("application_id", options.applicationId);
  const { data, error } = await query;
  if (error) throw new DataAccessError("書類を取得できませんでした");
  const rows = data ?? [];
  const names = await companyNames(supabase, [...new Set(rows.map((r) => r.application_id).filter((v): v is string => Boolean(v)))]);
  return summarize(rows, names);
}

/** 書類1件（全版）。見つからなければ null */
export async function getDraft(supabase: AppSupabaseClient, groupId: string): Promise<DraftDetail | null> {
  const { data, error } = await supabase
    .from("document_versions")
    .select("*")
    .eq("group_id", groupId)
    .order("version", { ascending: false });
  if (error) throw new DataAccessError("書類を取得できませんでした");
  if (!data || data.length === 0) return null;
  const names = await companyNames(supabase, data[0].application_id ? [data[0].application_id] : []);
  const [summary] = summarize(data, names);
  return { ...summary, documentId: data.find((r) => r.document_id)?.document_id ?? null, versions: data.map(toVersion) };
}
