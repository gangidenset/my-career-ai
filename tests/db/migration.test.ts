/**
 * マイグレーションSQLの検証（PGlite = WASM版PostgreSQLで実行）。
 * Supabase固有の auth / storage スキーマは最小限のスタブで代替する。
 * 本物のSupabaseでの適用確認は README の手順で行うこと。
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const USER_A = "11111111-1111-1111-1111-111111111111";
const USER_B = "22222222-2222-2222-2222-222222222222";

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to authenticated, anon;

  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  alter table storage.objects enable row level security;
`;

const GRANTS = `
  grant usage on schema public, storage to authenticated, anon;
  grant all on all tables in schema public to authenticated;
  grant all on storage.objects to authenticated;
`;

let db: PGlite;

async function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

const TABLES = [
  "profiles",
  "career_histories",
  "skills",
  "documents",
  "companies",
  "job_postings",
  "applications",
  "interviews",
  "ai_conversations",
  "ai_messages",
  "ai_analysis",
  "tasks",
  "activity_logs",
  "document_versions",
];

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  await db.exec(readFileSync("supabase/migrations/20261223000000_initial_schema.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261223000100_storage.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261223000200_document_parsing.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261223000300_agent_memory.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261223000400_jobs.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261223000500_writing_interviews.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261223000600_activity.sql", "utf8"));
  await db.exec(GRANTS);
  await db.exec(`insert into auth.users (id) values ('${USER_A}'), ('${USER_B}');`);
});

afterAll(async () => {
  await db?.close();
});

describe("初期スキーマ", () => {
  it("仕様書6章のテーブルがすべて作成され、RLSが有効", async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
        where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    );
    expect(rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort());
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });

  it("全テーブルに user_id と created_at がある", async () => {
    for (const table of TABLES) {
      const { rows } = await db.query<{ column_name: string }>(
        `select column_name from information_schema.columns
          where table_schema = 'public' and table_name = $1`,
        [table],
      );
      const cols = rows.map((r) => r.column_name);
      expect(cols, table).toContain("user_id");
      expect(cols, table).toContain("created_at");
      if (table !== "activity_logs") expect(cols, table).toContain("updated_at");
    }
  });

  it("documents バケットは非公開", async () => {
    const { rows } = await db.query<{ public: boolean }>(
      `select public from storage.buckets where id = 'documents'`,
    );
    expect(rows).toEqual([{ public: false }]);
  });
});

describe("RLS（本人のデータのみアクセス可能）", () => {
  it("user_id は auth.uid() が自動で入り、他人のデータは見えない", async () => {
    await asUser(USER_A, () =>
      db.exec(`insert into public.companies (name) values ('A社（テスト）');`),
    );
    await asUser(USER_B, () =>
      db.exec(`insert into public.companies (name) values ('B社（テスト）');`),
    );

    const seenByA = await asUser(USER_A, () =>
      db.query<{ name: string; user_id: string }>(`select name, user_id from public.companies`),
    );
    expect(seenByA.rows).toEqual([{ name: "A社（テスト）", user_id: USER_A }]);

    const seenByB = await asUser(USER_B, () =>
      db.query<{ name: string }>(`select name from public.companies`),
    );
    expect(seenByB.rows).toEqual([{ name: "B社（テスト）" }]);
  });

  it("他人の user_id ではINSERTできない", async () => {
    await expect(
      asUser(USER_A, () =>
        db.exec(`insert into public.companies (user_id, name) values ('${USER_B}', 'なりすまし');`),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("他人のデータは更新・削除できない", async () => {
    await asUser(USER_A, async () => {
      await db.exec(`update public.companies set name = '改ざん' where name = 'B社（テスト）';`);
      await db.exec(`delete from public.companies where name = 'B社（テスト）';`);
    });
    const { rows } = await db.query<{ name: string }>(
      `select name from public.companies where user_id = '${USER_B}'`,
    );
    expect(rows).toEqual([{ name: "B社（テスト）" }]);
  });

  it("未ログイン（anon）は何も読めない", async () => {
    await db.exec(`set role anon;`);
    try {
      await expect(db.query(`select * from public.companies`)).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec(`reset role;`);
    }
  });

  it("activity_logs は更新できない（追記専用）", async () => {
    await asUser(USER_A, async () => {
      await db.exec(`insert into public.activity_logs (action, summary) values ('test', '元の記録');`);
      await db.exec(`update public.activity_logs set summary = '改ざん';`);
      const { rows } = await db.query<{ summary: string }>(`select summary from public.activity_logs`);
      expect(rows).toEqual([{ summary: "元の記録" }]);
    });
  });

  it("updated_at が更新時に自動更新される", async () => {
    await asUser(USER_A, async () => {
      await db.exec(`insert into public.tasks (title) values ('テストタスク');`);
      const before = await db.query<{ updated_at: Date }>(`select updated_at from public.tasks`);
      await new Promise((r) => setTimeout(r, 20));
      // PGliteでは同一トランザクション外なので now() が進む
      await db.exec(`update public.tasks set title = '更新後';`);
      const after = await db.query<{ updated_at: Date }>(`select updated_at from public.tasks`);
      expect(after.rows[0].updated_at.getTime()).toBeGreaterThan(before.rows[0].updated_at.getTime());
    });
  });

  it("Storage：自分のフォルダにのみファイルを置ける", async () => {
    await asUser(USER_A, () =>
      db.exec(`insert into storage.objects (bucket_id, name) values ('documents', '${USER_A}/cv.pdf');`),
    );
    await expect(
      asUser(USER_A, () =>
        db.exec(`insert into storage.objects (bucket_id, name) values ('documents', '${USER_B}/cv.pdf');`),
      ),
    ).rejects.toThrow(/row-level security/);
    const seenByB = await asUser(USER_B, () => db.query(`select name from storage.objects`));
    expect(seenByB.rows).toEqual([]);
  });
});

describe("書類解析（Phase 2）", () => {
  it("AI解析ステータスは決められた値のみ・保存パスは重複不可", async () => {
    await asUser(USER_A, async () => {
      await db.exec(
        `insert into public.documents (kind, title, storage_path, file_name, mime_type, size_bytes)
         values ('cv', '職務経歴書', '${USER_A}/doc-1.pdf', 'cv.pdf', 'application/pdf', 100);`,
      );
      const { rows } = await db.query<{ ai_parse_status: string }>(`select ai_parse_status from public.documents`);
      expect(rows).toEqual([{ ai_parse_status: "none" }]);
      await expect(db.exec(`update public.documents set ai_parse_status = 'unknown';`)).rejects.toThrow(/check/);
      await expect(
        db.exec(
          `insert into public.documents (kind, title, storage_path, file_name, mime_type, size_bytes)
           values ('cv', '重複', '${USER_A}/doc-1.pdf', 'cv.pdf', 'application/pdf', 100);`,
        ),
      ).rejects.toThrow(/duplicate key/);
    });
  });
});

describe("AI転職エージェント（Phase 3）", () => {
  it("会話を削除するとメッセージも削除され、他人の会話は見えない", async () => {
    await asUser(USER_A, async () => {
      const { rows } = await db.query<{ id: string; summarized_message_count: number }>(
        `insert into public.ai_conversations (mode, title) values ('career', 'テスト') returning id, summarized_message_count`,
      );
      expect(rows[0].summarized_message_count).toBe(0);
      await db.exec(`insert into public.ai_messages (conversation_id, role, content) values ('${rows[0].id}', 'user', 'こんにちは');`);
      await expect(
        db.exec(`insert into public.ai_messages (conversation_id, role, content) values ('${rows[0].id}', 'system', 'x');`),
      ).rejects.toThrow(/check/);
    });
    const seenByB = await asUser(USER_B, () => db.query(`select * from public.ai_messages`));
    expect(seenByB.rows).toEqual([]);
    await asUser(USER_A, async () => {
      await db.exec(`delete from public.ai_conversations;`);
      const { rows } = await db.query(`select * from public.ai_messages`);
      expect(rows).toEqual([]);
    });
  });
});

describe("Phase 4：求人・企業管理", () => {
  it("他人の企業・求人・応募は参照できない（外部キーの所有者チェック）", async () => {
    const { rows } = await asUser(USER_B, () =>
      db.query<{ id: string }>(`insert into public.companies (name) values ('B社（所有者チェック）') returning id`),
    );
    const bCompany = rows[0].id;
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.applications (company_id) values ('${bCompany}');`)),
    ).rejects.toThrow(/does not belong to the user/);
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.job_postings (company_id, title) values ('${bCompany}', '求人');`)),
    ).rejects.toThrow(/does not belong to the user/);

    // 自分の企業なら登録でき、後から他人の企業に付け替えることもできない
    const own = await asUser(USER_A, () =>
      db.query<{ id: string }>(
        `with c as (insert into public.companies (name) values ('A社（所有者チェック）') returning id)
         insert into public.applications (company_id) select id from c returning id`,
      ),
    );
    await expect(
      asUser(USER_A, () => db.exec(`update public.applications set company_id = '${bCompany}' where id = '${own.rows[0].id}';`)),
    ).rejects.toThrow(/does not belong to the user/);
  });

  it("URL は http(s) のみ・年収は下限 <= 上限", async () => {
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.companies (name, website_url) values ('X', 'javascript:alert(1)');`)),
    ).rejects.toThrow(/companies_website_url_scheme/);
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.job_postings (title, url) values ('X', 'data:text/html,x');`)),
    ).rejects.toThrow(/job_postings_url_scheme/);
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.job_postings (title, salary_min, salary_max) values ('X', 800, 600);`)),
    ).rejects.toThrow(/job_postings_salary_range/);
  });
});

describe("Phase 5：書類・面接対策", () => {
  it("書類の版：同じ版番号は1つ・最終確定は1つの書類につき1つ", async () => {
    const group = "11111111-1111-4111-8111-111111111111";
    await asUser(USER_A, () =>
      db.exec(`insert into public.document_versions (group_id, doc_type, version, content) values
        ('${group}', 'self_pr', 1, '初版'), ('${group}', 'self_pr', 2, '改善版');`),
    );
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.document_versions (group_id, doc_type, version, content) values ('${group}', 'self_pr', 2, '重複');`)),
    ).rejects.toThrow(/document_versions_group_version/);
    await asUser(USER_A, () => db.exec(`update public.document_versions set is_final = true where group_id = '${group}' and version = 1;`));
    await expect(
      asUser(USER_A, () => db.exec(`update public.document_versions set is_final = true where group_id = '${group}' and version = 2;`)),
    ).rejects.toThrow(/document_versions_one_final/);
  });

  it("書類の版は同じユーザー・同じ種類でまとめる（他人の書類に版を追加できない）", async () => {
    const group = "22222222-2222-4222-8222-222222222222";
    await asUser(USER_A, () => db.exec(`insert into public.document_versions (group_id, doc_type, version, content) values ('${group}', 'cv', 1, 'A');`));
    await expect(
      asUser(USER_B, () => db.exec(`insert into public.document_versions (group_id, doc_type, version, content) values ('${group}', 'cv', 2, 'B');`)),
    ).rejects.toThrow(/does not match its group/);
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.document_versions (group_id, doc_type, version, content) values ('${group}', 'self_pr', 2, 'A');`)),
    ).rejects.toThrow(/does not match its group/);
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.document_versions (doc_type, content) values ('cv', '');`)),
    ).rejects.toThrow(/document_versions_content_length/);
  });

  it("面接の質問・回答は配列のみ", async () => {
    await expect(
      asUser(USER_A, () => db.exec(`update public.interviews set questions = '{}'::jsonb;`)),
    ).resolves.not.toThrow(); // 対象行なし
    const app = await asUser(USER_A, () =>
      db.query<{ id: string }>(
        `with c as (insert into public.companies (name) values ('面接社') returning id)
         insert into public.applications (company_id) select id from c returning id`,
      ),
    );
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.interviews (application_id, stage, questions) values ('${app.rows[0].id}', 'first', '{"a":1}');`)),
    ).rejects.toThrow(/interviews_questions_array/);
  });
});

describe("Phase 6：活動管理", () => {
  it("タスク：本人のみ参照でき、空のタスク・長すぎるメモは保存できない", async () => {
    await asUser(USER_A, () => db.exec(`insert into public.tasks (title, due_date, priority) values ('志望動機を仕上げる', '2026-12-25', 1);`));
    const seenByB = await asUser(USER_B, () => db.query(`select * from public.tasks`));
    expect(seenByB.rows).toHaveLength(0);
    await expect(asUser(USER_A, () => db.exec(`insert into public.tasks (title) values ('   ');`))).rejects.toThrow(/tasks_title_length/);
    await expect(
      asUser(USER_A, () => db.exec(`insert into public.tasks (title, description) values ('a', repeat('x', 2001));`)),
    ).rejects.toThrow(/tasks_description_length/);
    await expect(asUser(USER_A, () => db.exec(`insert into public.tasks (title, priority) values ('a', 4);`))).rejects.toThrow();
  });
});
