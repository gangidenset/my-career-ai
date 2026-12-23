import "server-only";

import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { isAllowedByRobots } from "@/lib/jobs/robots";

/**
 * 求人ページ（公開ページ）の取得。本人が登録したURLを、本人の操作時に1回だけ取得する。
 * - http(s) の標準ポートのみ。社内ネットワーク・ローカルのアドレスへは接続しない（SSRF対策）
 *   名前解決の結果を接続時に検査するため、DNSの切り替え（リバインディング）にも対応
 * - リダイレクトは3回まで、毎回同じ検査を行う
 * - robots.txt で禁止されているページ、ログインが必要なページは取得しない
 * - 10秒・2MBで打ち切る
 */

export class PageFetchError extends Error {}

export type FetchedPage = { url: string; html: string; contentType: string; fetchedAt: string };

export type FetchOptions = {
  timeoutMs?: number;
  maxBytes?: number;
  /** テスト専用：ローカルのテストサーバーへの接続を許可する */
  allowPrivateNetwork?: boolean;
};

const USER_AGENT = "MyCareerAI/1.0 (personal job tracker; fetches a single page on the user's request)";
const MAX_REDIRECTS = 3;

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["2001:db8::", 32], ["100::", 64],
] as const) blocked.addSubnet(net, prefix, "ipv6");

/** インターネット上の公開アドレスか（社内・ローカル・予約済みのアドレスは false） */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family !== 6) return false;
  const lower = address.toLowerCase();
  // IPv4 埋め込み（::ffff:a.b.c.d、64:ff9b::a.b.c.d）は IPv4 として検査
  const embedded = lower.match(/^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  if (embedded) return isPublicAddress(embedded[1]);
  if (lower.startsWith("::ffff:") || lower.startsWith("64:ff9b::")) return false;
  return !blocked.check(address, "ipv6");
}

/** 取得してよいURLか（形式の検査）。問題があれば理由を返す */
export function checkFetchableUrl(raw: string, allowPrivateNetwork = false): { ok: true; url: URL } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: "URLの形式が正しくありません" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, error: "http:// または https:// のURLを入力してください" };
  if (url.username || url.password) return { ok: false, error: "ユーザー名・パスワードを含むURLは取得できません" };
  if (!allowPrivateNetwork) {
    if (url.port && url.port !== "80" && url.port !== "443") return { ok: false, error: "標準以外のポートのURLは取得できません" };
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) && !isPublicAddress(host)) return { ok: false, error: "このアドレスのページは取得できません" };
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
      return { ok: false, error: "このアドレスのページは取得できません" };
    }
  }
  return { ok: true, url };
}

function safeLookup(allowPrivateNetwork: boolean): LookupFunction {
  return (hostname, options, callback) => {
    dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
      if (err) return callback(err, "", 0);
      const list = addresses as LookupAddress[];
      const usable = allowPrivateNetwork ? list : list.filter((a) => isPublicAddress(a.address));
      if (usable.length === 0 || usable.length !== list.length) {
        return callback(new PageFetchError("このアドレスのページは取得できません"), "", 0);
      }
      if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, usable);
      callback(null, usable[0].address, usable[0].family);
    });
  };
}

type RawResponse = { status: number; headers: http.IncomingHttpHeaders; body: Buffer };

function request(url: URL, options: Required<FetchOptions>, accept: string): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method: "GET",
        lookup: safeLookup(options.allowPrivateNetwork),
        headers: { "user-agent": USER_AGENT, accept, "accept-language": "ja,en;q=0.8" },
        timeout: options.timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > options.maxBytes) {
            // 上限で打ち切り（それまでの内容を使う）
            chunks.push(chunk.subarray(0, chunk.length - (size - options.maxBytes)));
            res.destroy();
            resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) });
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new PageFetchError("ページの取得がタイムアウトしました")));
    req.on("error", (e) => reject(e instanceof PageFetchError ? e : new PageFetchError("ページを取得できませんでした")));
    req.end();
  });
}

/** リダイレクトをたどって取得（毎回URLを検査） */
async function get(raw: string, options: Required<FetchOptions>, accept: string): Promise<RawResponse & { url: URL }> {
  let current = raw;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const checked = checkFetchableUrl(current, options.allowPrivateNetwork);
    if (!checked.ok) throw new PageFetchError(checked.error);
    const res = await request(checked.url, options, accept);
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      current = new URL(res.headers.location, checked.url).toString();
      continue;
    }
    return { ...res, url: checked.url };
  }
  throw new PageFetchError("リダイレクトが多すぎるため取得できませんでした");
}

function decode(body: Buffer, contentType: string): string {
  const fromHeader = contentType.match(/charset=["']?([\w-]+)/i)?.[1];
  const head = body.subarray(0, 4096).toString("latin1");
  const fromMeta = head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  const label = (fromHeader ?? fromMeta ?? "utf-8").toLowerCase();
  try {
    return new TextDecoder(label).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

export async function fetchPublicPage(raw: string, opts: FetchOptions = {}): Promise<FetchedPage> {
  const options: Required<FetchOptions> = {
    timeoutMs: opts.timeoutMs ?? 10_000,
    maxBytes: opts.maxBytes ?? 2 * 1024 * 1024,
    allowPrivateNetwork: opts.allowPrivateNetwork ?? false,
  };
  const checked = checkFetchableUrl(raw, options.allowPrivateNetwork);
  if (!checked.ok) throw new PageFetchError(checked.error);

  // robots.txt（取得できなければ許可として扱う）
  try {
    const robots = await get(new URL("/robots.txt", checked.url).toString(), { ...options, maxBytes: 512 * 1024 }, "text/plain");
    if (robots.status >= 200 && robots.status < 300) {
      const path = `${checked.url.pathname}${checked.url.search}`;
      if (!isAllowedByRobots(robots.body.toString("utf8"), path)) {
        throw new PageFetchError("このサイトは自動取得を許可していないため、ページの本文を貼り付けてください");
      }
    }
  } catch (error) {
    if (error instanceof PageFetchError && error.message.includes("許可していない")) throw error;
  }

  const res = await get(checked.url.toString(), options, "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.8");
  if (res.status === 401 || res.status === 403 || res.status === 407) {
    throw new PageFetchError("ログインが必要なページ、またはアクセスが制限されたページのため取得できません");
  }
  if (res.status === 404 || res.status === 410) throw new PageFetchError("ページが見つかりませんでした（掲載が終了した可能性があります）");
  if (res.status < 200 || res.status >= 300) throw new PageFetchError(`ページを取得できませんでした（HTTP ${res.status}）`);

  const contentType = String(res.headers["content-type"] ?? "");
  if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
    throw new PageFetchError("Webページ以外（PDF・画像など）は取得できません。本文を貼り付けてください");
  }
  return { url: res.url.toString(), html: decode(res.body, contentType), contentType, fetchedAt: new Date().toISOString() };
}
