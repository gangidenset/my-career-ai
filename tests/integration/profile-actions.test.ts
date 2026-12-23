/**
 * Phase 2 の Server Action を、実際の PostgreSQL（マイグレーション適用済み・RLS有効）と
 * PostgREST に対して実行する統合テスト。Storage と Claude API のみ代替実装を使う。
 * 実行方法は README「テスト」を参照（scripts/integration-db.sh start → npm run test:integration）。
 */
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/lib/auth";
import { clientFor, integrationConfigured } from "../support/integration-client";
import { fakeAnthropic } from "../support/fake-anthropic";
import { makeDocx, makePdf } from "../support/fixtures";

const auth = vi.hoisted(() => ({ current: { mode: "demo" } as AuthContext }));
const ai = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/lib/auth", () => ({ getAuthContext: async () => auth.current }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/ai/config", () => ({
  AI_MODEL: "claude-opus-5-6",
  createAnthropicClient: () => ai.client,
  isAiConfigured: () => ai.client !== null,
}));

const { saveBasicInfo, savePreferences, saveCareer, deleteCareer, saveSkill, deleteSkill } = await import(
  "@/app/(app)/profile/actions"
);
const { registerDocument, updateDocument, deleteDocument, analyzeDocument, applyExtraction } = await import(
  "@/app/(app)/profile/document-actions"
);
const { getProfileBundle } = await import("@/lib/data/profile");

const USER_A = randomUUID();
const USER_B = randomUUID();
const a = clientFor(USER_A);
const b = clientFor(USER_B);

function signInAs(user: typeof a, id: string) {
  auth.current = { mode: "authenticated", supabase: user.supabase, user: { id, email: null } };
}

function form(values: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.append(k, v);
  return fd;
}

const pg = new Client({ connectionString: process.env.INTEGRATION_PG_URL });

describe.skipIf(!integrationConfigured)("プロフィール・書類の Server Action（統合）", () => {
  beforeAll(async () => {
    await pg.connect();
    await pg.query("insert into auth.users (id) values ($1), ($2)", [USER_A, USER_B]);
  });
  afterAll(async () => {
    await pg.end();
  });
  beforeEach(() => {
    signInAs(a, USER_A);
    ai.client = null;
  });

  it("デモモードでは保存を拒否する", async () => {
    auth.current = { mode: "demo" };
    const res = await saveBasicInfo({ ok: true }, form({ fullName: "x", age: "", location: "" }));
    expect(res).toMatchObject({ ok: false, error: expect.stringMatching(/デモモード/) });
  });

  it("基本情報・希望条件を保存し、入力エラーは項目ごとに返す", async () => {
    expect(await saveBasicInfo({ ok: true }, form({ fullName: "テスト 太郎", age: "32", location: "東京都" }))).toMatchObject({ ok: true });
    expect(
      await savePreferences(
        { ok: true },
        form({ desiredJobTypes: "Webエンジニア、PM", desiredLocations: "東京都", desiredSalaryMin: "600", desiredSalaryMax: "800", jobChangeReason: "成長のため", priorities: "年収\nリモート" }),
      ),
    ).toMatchObject({ ok: true });

    const bad = await saveBasicInfo({ ok: true }, form({ fullName: "", age: "999", location: "" }));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.fieldErrors?.age).toBeTruthy();

    const { profile } = await getProfileBundle(a.supabase);
    expect(profile).toMatchObject({
      fullName: "テスト 太郎",
      age: 32,
      desiredJobTypes: ["Webエンジニア", "PM"],
      desiredSalaryMin: 600,
      priorities: ["年収", "リモート"],
    });

    // 操作履歴が残る
    const { rows } = await pg.query("select action from activity_logs where user_id = $1", [USER_A]);
    expect(rows.map((r) => r.action)).toEqual(["profile.updated", "profile.updated"]);
  });

  it("職歴の追加・更新・削除。他人のデータは更新・削除できない", async () => {
    const created = await saveCareer(
      { ok: true },
      form({ id: "", kind: "work", organization: "架空株式会社", title: "エンジニア", startDate: "2020-04", endDate: "", isCurrent: "on", description: "開発" }),
    );
    expect(created.ok).toBe(true);
    const [career] = (await getProfileBundle(a.supabase)).careers;
    expect(career).toMatchObject({ organization: "架空株式会社", startDate: "2020-04", endDate: null, isCurrent: true });

    expect(
      (await saveCareer({ ok: true }, form({ id: career.id, kind: "work", organization: "架空株式会社（更新）", title: "", startDate: "2020-04", endDate: "2024-03", description: "" }))).ok,
    ).toBe(true);
    expect((await getProfileBundle(a.supabase)).careers[0]).toMatchObject({ organization: "架空株式会社（更新）", endDate: "2024-03", isCurrent: false });

    // Bとしては見えない・更新も削除もできない
    signInAs(b, USER_B);
    expect((await getProfileBundle(b.supabase)).careers).toEqual([]);
    const hijack = await saveCareer({ ok: true }, form({ id: career.id, kind: "work", organization: "乗っ取り", title: "", startDate: "", endDate: "", description: "" }));
    expect(hijack).toMatchObject({ ok: false });
    await deleteCareer(career.id);

    signInAs(a, USER_A);
    expect((await getProfileBundle(a.supabase)).careers[0].organization).toBe("架空株式会社（更新）");
    expect((await deleteCareer(career.id)).ok).toBe(true);
    expect((await getProfileBundle(a.supabase)).careers).toEqual([]);
  });

  it("スキルの追加・削除", async () => {
    expect((await saveSkill({ ok: true }, form({ id: "", category: "skill", name: "TypeScript", level: "4", years: "5" }))).ok).toBe(true);
    const [skill] = (await getProfileBundle(a.supabase)).skills;
    expect(skill).toMatchObject({ name: "TypeScript", level: 4, years: 5 });
    expect((await deleteSkill(skill.id)).ok).toBe(true);
    expect((await getProfileBundle(a.supabase)).skills).toEqual([]);
  });

  describe("書類", () => {
    async function upload(bytes: Uint8Array, ext: "pdf" | "docx", fileName = `職務経歴書.${ext}`) {
      const path = `${USER_A}/${randomUUID()}.${ext}`;
      a.storage.files.set(path, bytes);
      return { path, result: await registerDocument({ storagePath: path, fileName, title: "職務経歴書", kind: "cv" }) };
    }

    it("アップロードしたWordを登録し、テキストを抽出する", async () => {
      const { result } = await upload(await makeDocx(["職務経歴書", "架空ソフトウェア株式会社 2020年4月〜"]), "docx");
      expect(result.ok).toBe(true);
      const doc = (await getProfileBundle(a.supabase)).documents.find((d) => result.ok && d.id === result.data?.id);
      expect(doc).toMatchObject({ extractionStatus: "done", aiParseStatus: "none", mimeType: expect.stringContaining("wordprocessingml") });
      const { rows } = await pg.query("select extracted_text from documents where id = $1", [doc!.id]);
      expect(rows[0].extracted_text).toContain("架空ソフトウェア株式会社");
    });

    it("他人のフォルダ・拡張子と中身の不一致は登録しない（不正ファイルは削除）", async () => {
      const other = await registerDocument({ storagePath: `${USER_B}/${randomUUID()}.pdf`, fileName: "a.pdf", title: "x", kind: "cv" });
      expect(other).toMatchObject({ ok: false, error: expect.stringMatching(/アップロード先/) });

      const { path, result } = await upload(await makeDocx(["偽装"]), "pdf", "fake.pdf");
      expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/形式/) });
      expect(a.storage.files.has(path)).toBe(false);
    });

    it("AI解析 → 確認・修正した内容をプロフィールに反映（重複スキルはスキップ）", async () => {
      await saveSkill({ ok: true }, form({ id: "", category: "skill", name: "typescript", level: "", years: "" }));
      const { result } = await upload(await makePdf(["Resume", "Sample Software Inc."]), "pdf");
      if (!result.ok || !result.data) throw new Error("upload failed");
      const id = result.data.id;

      // AI未設定
      expect(await analyzeDocument(id)).toMatchObject({ ok: false, error: expect.stringMatching(/ANTHROPIC_API_KEY/) });

      // AIの応答拒否は failed として記録
      ai.client = fakeAnthropic({ stop_reason: "refusal" }).client;
      expect((await analyzeDocument(id)).ok).toBe(false);
      expect((await getProfileBundle(a.supabase)).documents.find((d) => d.id === id)).toMatchObject({ aiParseStatus: "failed" });

      ai.client = fakeAnthropic().client;
      expect((await analyzeDocument(id)).ok).toBe(true);
      expect((await getProfileBundle(a.supabase)).documents.find((d) => d.id === id)).toMatchObject({ aiParseStatus: "done", appliedAt: null });

      const applied = await applyExtraction({
        documentId: id,
        profile: { location: "神奈川県" },
        careers: [
          { id: "", kind: "work", organization: "架空ソフトウェア株式会社（修正）", title: "Webエンジニア", startDate: "2020-04", endDate: "", isCurrent: true, description: "SaaSの開発" },
        ],
        skills: [
          { id: "", category: "skill", name: "TypeScript", level: "", years: "5" },
          { id: "", category: "certification", name: "応用情報技術者", level: "", years: "" },
        ],
      });
      expect(applied).toMatchObject({ ok: true, message: expect.stringMatching(/スキップ/) });

      const bundle = await getProfileBundle(a.supabase);
      expect(bundle.profile.location).toBe("神奈川県");
      expect(bundle.profile.fullName).toBe("テスト 太郎"); // 選んでいない項目は変更しない
      expect(bundle.careers.map((c) => c.organization)).toContain("架空ソフトウェア株式会社（修正）");
      expect(bundle.skills.map((s) => s.name).sort()).toEqual(["typescript", "応用情報技術者"]);
      expect(bundle.documents.find((d) => d.id === id)?.appliedAt).not.toBeNull();

      // 不正な入力は拒否
      expect((await applyExtraction({ documentId: id, profile: { email: "x" }, careers: [], skills: [] })).ok).toBe(false);
      // 他人は反映できない
      signInAs(b, USER_B);
      expect((await applyExtraction({ documentId: id, profile: {}, careers: [], skills: [] })).ok).toBe(false);
    });

    it("書類名の変更・削除（元ファイルも削除）。他人は操作できない", async () => {
      const { path, result } = await upload(await makePdf(["Delete me"]), "pdf");
      if (!result.ok || !result.data) throw new Error("upload failed");
      const id = result.data.id;

      expect((await updateDocument({ id, title: "新しい名前", kind: "resume" })).ok).toBe(true);

      signInAs(b, USER_B);
      expect((await updateDocument({ id, title: "乗っ取り", kind: "cv" })).ok).toBe(false);
      expect((await deleteDocument(id)).ok).toBe(false);

      signInAs(a, USER_A);
      expect((await getProfileBundle(a.supabase)).documents.find((d) => d.id === id)).toMatchObject({ title: "新しい名前", kind: "resume" });
      expect((await deleteDocument(id)).ok).toBe(true);
      expect(a.storage.files.has(path)).toBe(false);
      expect((await getProfileBundle(a.supabase)).documents.find((d) => d.id === id)).toBeUndefined();
    });
  });
});
