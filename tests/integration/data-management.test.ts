/**
 * データ管理（Phase 7：エクスポート・一括削除）の統合テスト。PostgreSQL（RLS有効）+ PostgREST に対して実行する。
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/lib/auth";
import { clientFor, integrationConfigured } from "../support/integration-client";

const state = vi.hoisted(() => ({ auth: { mode: "demo" } as AuthContext }));
vi.mock("@/lib/auth", () => ({ getAuthContext: async () => state.auth }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/ai/config", () => ({ AI_MODEL: "claude-opus-5-6", createAnthropicClient: () => null, isAiConfigured: () => false }));

const jobs = await import("@/app/(app)/jobs/actions");
const activity = await import("@/app/(app)/activity/actions");
const settings = await import("@/app/(app)/settings/actions");
const { GET: exportRoute } = await import("@/app/(app)/settings/export/route");
const { USER_DATA_TABLES } = await import("@/lib/data/user-data");

const USER_A = randomUUID();
const USER_B = randomUUID();
const a = clientFor(USER_A);
const b = clientFor(USER_B);
const pg = new Client({ connectionString: process.env.INTEGRATION_PG_URL });

function signInAs(user: typeof a, id: string) {
  state.auth = { mode: "authenticated", supabase: user.supabase, user: { id, email: null } };
}
function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.append(k, v);
  return fd;
}
async function seed(user: typeof a, id: string, name: string) {
  signInAs(user, id);
  await pg.query("insert into profiles (user_id, full_name) values ($1, $2)", [id, `${name} 太郎`]);
  const path = `${id}/resume.pdf`;
  await pg.query(
    "insert into documents (user_id, kind, title, storage_path, file_name, mime_type, size_bytes) values ($1, 'resume', '履歴書', $2, 'resume.pdf', 'application/pdf', 3)",
    [id, path],
  );
  user.storage.files.set(path, new Uint8Array([1, 2, 3]));
  const app = await jobs.createApplication({ ok: true }, form({ companyName: `${name}株式会社`, title: "エンジニア", status: "applied" }));
  const applicationId = app.ok ? app.data!.id : "";
  await jobs.addInterview({ ok: true }, form({ applicationId, stage: "first", scheduledAt: "" }));
  await activity.createTask({ ok: true }, form({ title: `${name}の準備`, dueDate: "", priority: "", applicationId, description: "" }));
}
async function countRows(id: string) {
  const counts: Record<string, number> = {};
  for (const t of USER_DATA_TABLES) {
    const { rows } = await pg.query(`select count(*)::int as n from public.${t} where user_id = $1`, [id]);
    counts[t] = rows[0].n;
  }
  return counts;
}

describe.skipIf(!integrationConfigured)("データ管理（統合）", () => {
  beforeAll(async () => {
    await pg.connect();
    await pg.query("insert into auth.users (id) values ($1), ($2)", [USER_A, USER_B]);
    await seed(a, USER_A, "エー");
    await seed(b, USER_B, "ビー");
  });
  afterAll(async () => {
    await pg.end();
  });

  it("全テーブルがエクスポート・削除の対象になっている", async () => {
    const { rows } = await pg.query(
      "select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id' order by 1",
    );
    expect([...USER_DATA_TABLES].sort()).toEqual(rows.map((r) => r.table_name));
  });

  it("エクスポートは本人のデータだけをJSONファイルで返す", async () => {
    signInAs(a, USER_A);
    const res = await exportRoute();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="my-career-ai-\d{4}-\d{2}-\d{2}\.json"$/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body).toMatchObject({ app: "My Career AI", formatVersion: 1 });
    expect(body.tables.profiles).toEqual([expect.objectContaining({ user_id: USER_A, full_name: "エー 太郎" })]);
    expect(body.counts).toMatchObject({ companies: 1, applications: 1, interviews: 1, tasks: 1, documents: 1 });
    const text = JSON.stringify(body);
    expect(text).not.toContain(USER_B);
    expect(text).not.toContain("ビー");
  });

  it("デモモードではエクスポート・削除できない", async () => {
    state.auth = { mode: "demo" };
    expect((await exportRoute()).status).toBe(404);
    expect(await settings.deleteAllData("すべて削除")).toMatchObject({ ok: false });
  });

  it("確認の文字が違えば削除しない", async () => {
    signInAs(a, USER_A);
    expect(await settings.deleteAllData("削除")).toMatchObject({ ok: false, error: expect.stringContaining("すべて削除") });
    expect((await countRows(USER_A)).profiles).toBe(1);
  });

  it("一括削除は本人のデータとファイルだけをすべて消す", async () => {
    signInAs(a, USER_A);
    const before = await countRows(USER_A);
    expect(before.activity_logs).toBeGreaterThan(0);

    expect(await settings.deleteAllData(" すべて削除 ")).toEqual({ ok: true, message: "すべてのデータを削除しました" });

    expect(Object.values(await countRows(USER_A)).every((n) => n === 0)).toBe(true);
    expect(a.storage.files.size).toBe(0);
    const other = await countRows(USER_B);
    expect(other).toMatchObject({ profiles: 1, documents: 1, companies: 1, applications: 1, interviews: 1, tasks: 1 });
    expect(b.storage.files.size).toBe(1);

    // 何もない状態でもう一度実行しても成功する
    expect(await settings.deleteAllData("すべて削除")).toMatchObject({ ok: true });
  });
});
