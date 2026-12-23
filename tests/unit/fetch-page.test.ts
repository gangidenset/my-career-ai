/**
 * 求人ページ取得（サーバー側）のテスト。ローカルのテスト用HTTPサーバーを相手にする。
 * 通常は内部アドレスへの接続を拒否するため、ここでは allowPrivateNetwork（テスト専用）を使う。
 */
import { lookup } from "node:dns/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { hostname } from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fetchPublicPage, isPublicAddress } from "@/lib/jobs/fetch-page";

let server: Server;
let base = "";
const hits: string[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    hits.push(`${req.url} ${req.headers["user-agent"]}`);
    const url = req.url ?? "/";
    if (url === "/robots.txt") {
      res.writeHead(200, { "content-type": "text/plain" }).end("User-agent: *\nDisallow: /blocked/\n");
    } else if (url === "/job") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<title>求人</title><p>本文</p>");
    } else if (url === "/sjis") {
      res.writeHead(200, { "content-type": "text/html; charset=Shift_JIS" }).end(Buffer.from([0x8b, 0x81, 0x90, 0x6c])); // 「求人」
    } else if (url === "/login") {
      res.writeHead(401).end();
    } else if (url === "/gone") {
      res.writeHead(404).end();
    } else if (url === "/pdf") {
      res.writeHead(200, { "content-type": "application/pdf" }).end("%PDF");
    } else if (url === "/big") {
      res.writeHead(200, { "content-type": "text/html" }).end("x".repeat(5000));
    } else if (url === "/slow") {
      setTimeout(() => res.writeHead(200, { "content-type": "text/html" }).end("late"), 2000);
    } else if (url.startsWith("/redirect/")) {
      const n = Number(url.split("/")[2]);
      res.writeHead(302, { location: n > 0 ? `/redirect/${n - 1}` : "/job" }).end();
    } else if (url === "/to-file") {
      res.writeHead(302, { location: "file:///etc/passwd" }).end();
    } else {
      res.writeHead(200, { "content-type": "text/html" }).end("blocked page");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const local = { allowPrivateNetwork: true };

describe("fetchPublicPage", () => {
  it("公開ページを取得し、文字コードを変換する。User-Agentを名乗る", async () => {
    const page = await fetchPublicPage(`${base}/job`, local);
    expect(page.html).toContain("本文");
    expect(page.url).toBe(`${base}/job`);
    expect(Date.parse(page.fetchedAt)).not.toBeNaN();
    expect(hits.some((h) => h.startsWith("/job MyCareerAI/"))).toBe(true);
    expect((await fetchPublicPage(`${base}/sjis`, local)).html).toBe("求人");
  });

  it("robots.txt で禁止されたページは取得しない", async () => {
    hits.length = 0;
    await expect(fetchPublicPage(`${base}/blocked/1`, local)).rejects.toThrow(/自動取得を許可していない/);
    expect(hits.map((h) => h.split(" ")[0])).toEqual(["/robots.txt"]);
  });

  it("ログインが必要・掲載終了・HTML以外はエラーにする", async () => {
    await expect(fetchPublicPage(`${base}/login`, local)).rejects.toThrow(/ログインが必要/);
    await expect(fetchPublicPage(`${base}/gone`, local)).rejects.toThrow(/見つかりません/);
    await expect(fetchPublicPage(`${base}/pdf`, local)).rejects.toThrow(/Webページ以外/);
  });

  it("サイズ上限（上限で打ち切る）・タイムアウト", async () => {
    expect((await fetchPublicPage(`${base}/big`, { ...local, maxBytes: 1000 })).html).toHaveLength(1000);
    await expect(fetchPublicPage(`${base}/slow`, { ...local, timeoutMs: 300 })).rejects.toThrow();
  });

  it("リダイレクトは3回まで。http(s) 以外への転送は拒否", async () => {
    expect((await fetchPublicPage(`${base}/redirect/2`, local)).url).toBe(`${base}/job`);
    await expect(fetchPublicPage(`${base}/redirect/5`, local)).rejects.toThrow();
    await expect(fetchPublicPage(`${base}/to-file`, local)).rejects.toThrow();
  });

  it("通常は内部アドレスへ接続しない（IP直接指定）", async () => {
    await expect(fetchPublicPage(`${base}/job`)).rejects.toThrow();
    await expect(fetchPublicPage("http://127.0.0.1/job")).rejects.toThrow(/取得できません/);
  });

  it("名前解決の結果が内部アドレスなら接続しない（DNSでの回避対策）", async () => {
    const name = hostname();
    const resolved = await lookup(name).catch(() => null);
    if (!resolved || isPublicAddress(resolved.address)) return; // この環境では確認できない
    hits.length = 0;
    await expect(fetchPublicPage(`http://${name}/job`)).rejects.toThrow();
    expect(hits).toEqual([]);
  });
});
