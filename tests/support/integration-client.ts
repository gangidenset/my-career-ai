import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { AppSupabaseClient } from "@/lib/auth";
import type { Database } from "@/types/database";

const REST_URL = process.env.INTEGRATION_REST_URL;
const JWT_SECRET = process.env.INTEGRATION_JWT_SECRET;

export const integrationConfigured = Boolean(REST_URL && JWT_SECRET);

const b64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

/** PostgREST用のJWT（Supabase Auth が発行するものと同じ role / sub を持つ） */
export function signJwt(sub: string): string {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(
    JSON.stringify({ sub, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 }),
  );
  const signature = createHmac("sha256", JWT_SECRET!).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

/** Storage の代わり（メモリ上）。本人フォルダ以外へのアクセスは拒否（StorageのRLSと同じ規則） */
export class FakeStorage {
  readonly files = new Map<string, Uint8Array>();
  constructor(private readonly userId: string) {}

  private owns(path: string) {
    return path.split("/")[0] === this.userId;
  }

  from() {
    return {
      download: async (path: string) =>
        this.owns(path) && this.files.has(path)
          ? { data: new Blob([this.files.get(path)! as BlobPart]), error: null }
          : { data: null, error: { message: "Object not found" } },
      remove: async (paths: string[]) => {
        for (const p of paths) if (this.owns(p)) this.files.delete(p);
        return { data: [], error: null };
      },
      createSignedUrl: async (path: string) =>
        this.owns(path) ? { data: { signedUrl: `https://storage.test/${path}?token=x` }, error: null } : { data: null, error: { message: "denied" } },
    };
  }
}

/**
 * 指定ユーザーとして PostgREST に接続する Supabase クライアント。
 * supabase-js は `${url}/rest/v1` を使うため、PostgREST のルートに書き換える。
 */
export function clientFor(userId: string): { supabase: AppSupabaseClient; storage: FakeStorage } {
  const token = signJwt(userId);
  const supabase = createClient<Database>("http://supabase.test", "test-publishable-key", {
    accessToken: async () => token,
    global: {
      fetch: (input, init) => {
        const url = String(input instanceof Request ? input.url : input).replace("http://supabase.test/rest/v1", REST_URL!);
        return fetch(url, init);
      },
    },
  });
  const storage = new FakeStorage(userId);
  Object.defineProperty(supabase, "storage", { value: storage });
  return { supabase, storage };
}
