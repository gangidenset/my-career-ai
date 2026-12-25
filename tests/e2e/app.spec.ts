import { expect, test } from "@playwright/test";

const PAGES = [
  { path: "/", heading: "ホーム" },
  { path: "/agent", heading: "AI転職エージェント" },
  { path: "/jobs", heading: "求人・企業管理" },
  { path: "/jobs/new", heading: "求人を登録" },
  { path: "/jobs/search", heading: "AI求人検索" },
  { path: "/profile", heading: "プロフィール・書類管理" },
  { path: "/activity/tasks", heading: "タスク" },
  { path: "/activity/schedule", heading: "スケジュール" },
  { path: "/activity/report", heading: "活動レポート" },
  { path: "/settings", heading: "データ管理" },
];

test.describe("基本画面", () => {
  for (const { path, heading } of PAGES) {
    test(`${path} が表示され、横スクロールが発生しない`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      const { scrollWidth, viewport } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(viewport);
      expect(viewport).toBe(page.viewportSize()!.width);
    });
  }

  test("サンプルデータであることが明示される", async ({ page }) => {
    for (const path of ["/", "/jobs", "/jobs/app-1", "/profile", "/activity/tasks", "/activity/schedule", "/activity/report"]) {
      await page.goto(path);
      await expect(page.getByTestId("sample-data-notice").first()).toBeVisible();
    }
  });
});

test.describe("活動管理（デモモード）", () => {
  test("ホーム：サンプルの提案・タスク・予定・活動履歴。書き込み操作は無効", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("suggestion-list").getByText("二次面接に向けて模擬面接を行いましょう")).toBeVisible();
    await expect(page.getByRole("button", { name: "提案を更新" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "タスクに追加" })).toHaveCount(0);
    await expect(page.getByText("今日のタスク", { exact: true })).toBeVisible();
    await expect(page.getByTestId("task-list").getByText("データエンジニア求人の志望動機を仕上げる")).toBeVisible();
    await expect(page.getByRole("button", { name: "タスクを追加" })).toBeDisabled();
    await expect(page.getByTestId("schedule-list").getByRole("link", { name: /面接： 二次面接/ })).toBeVisible();
    await expect(page.getByTestId("activity-feed").getByRole("link", { name: "スカイライン・ヘルスケア（架空）" })).toBeVisible();
  });

  test("タスク・スケジュール・レポートの切り替え。ホームのナビが選択状態", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "すべて" }).click();
    await expect(page).toHaveURL(/\/activity\/tasks$/);
    await expect(page.getByText("未完了のタスク（2件）")).toBeVisible();
    const nav = page.getByRole("navigation", { name: "メインナビゲーション" }).locator("visible=true");
    await expect(nav.getByRole("link", { name: /ホーム/ })).toHaveAttribute("aria-current", "page");

    const tabs = page.getByRole("navigation", { name: "活動管理" });
    await tabs.getByRole("link", { name: "スケジュール" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "スケジュール" })).toBeVisible();
    await expect(page.getByTestId("schedule-list").first().getByRole("link", { name: /内定の回答期限/ })).toBeVisible();

    await tabs.getByRole("link", { name: "活動レポート" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "活動レポート" })).toBeVisible();
    await expect(page.getByTestId("report-totals").getByText("面接対策・記録")).toBeVisible();
    await page.getByRole("link", { name: "1か月" }).click();
    await expect(page).toHaveURL(/period=30/);
    await expect(page.getByRole("link", { name: "1か月" })).toHaveAttribute("aria-current", "page");
  });

  test("/activity はタスクへ移動", async ({ page }) => {
    await page.goto("/activity");
    await expect(page).toHaveURL(/\/activity\/tasks$/);
  });
});

test.describe("ナビゲーション", () => {
  test("PCはサイドバー、スマホはボトムナビ", async ({ page, isMobile }) => {
    await page.goto("/");
    const sidebar = page.locator("aside").filter({ has: page.getByRole("navigation") });
    const bottomNav = page.locator("nav.fixed");
    if (isMobile) {
      await expect(bottomNav).toBeVisible();
      await expect(sidebar).toBeHidden();
    } else {
      await expect(sidebar).toBeVisible();
      await expect(bottomNav).toBeHidden();
    }
  });

  test("ナビから各画面へ移動できる", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "メインナビゲーション" }).locator("visible=true");
    await nav.getByRole("link", { name: /AI/ }).click();
    await expect(page).toHaveURL(/\/agent$/);
    await nav.getByRole("link", { name: /求人/ }).click();
    await expect(page).toHaveURL(/\/jobs$/);
    await nav.getByRole("link", { name: /プロフィール/ }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(nav.getByRole("link", { name: /プロフィール/ })).toHaveAttribute("aria-current", "page");
  });
});

test.describe("求人・企業管理", () => {
  test("選考段階で絞り込める", async ({ page }) => {
    await page.goto("/jobs");
    await expect(page.getByTestId("application-list").locator(":scope > li")).toHaveCount(5);
    await page.getByRole("link", { name: /^内定/ }).click();
    await expect(page).toHaveURL(/stage=offered/);
    await expect(page.getByTestId("application-list").locator(":scope > li")).toHaveCount(1);
  });

  test("不正な絞り込み値は無視される", async ({ page }) => {
    await page.goto("/jobs?stage=<script>");
    await expect(page.getByTestId("application-list").locator(":scope > li")).toHaveCount(5);
  });

  test("企業詳細とタブ切り替え", async ({ page }) => {
    await page.goto("/jobs");
    await page.getByTestId("application-list").getByRole("link").first().click();
    await expect(page).toHaveURL(/\/jobs\/app-1$/);
    await page.getByRole("tab", { name: "メモ" }).click();
    await expect(page.getByText("一次面接では設計方針")).toBeVisible();
  });

  test("デモモードでは登録・検索・AI分析のボタンが無効", async ({ page }) => {
    await page.goto("/jobs");
    await expect(page.getByRole("button", { name: "求人を登録" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "AI求人検索" })).toBeDisabled();

    await page.goto("/jobs/app-1");
    await page.getByRole("tab", { name: "AI分析" }).click();
    await expect(page.getByRole("button", { name: "AIで求人を分析" })).toBeDisabled();
    await page.getByRole("tab", { name: "企業研究" }).click();
    await expect(page.getByRole("button", { name: "AIで企業研究" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "選考状況を保存" })).toHaveCount(0);

    await page.goto("/jobs/new");
    await expect(page.getByRole("button", { name: "ページを読み込む" })).toBeDisabled();
    await page.goto("/jobs/search");
    await expect(page.getByRole("button", { name: "検索用のプロンプトを作成" })).toBeDisabled();
  });

  test("書類・面接対策：デモモードでは作成できない", async ({ page }) => {
    await page.goto("/jobs/app-1");
    await page.getByRole("tab", { name: "書類" }).click();
    await expect(page.getByRole("button", { name: "書類を作成" })).toBeDisabled();
    await page.goto("/profile?tab=documents");
    await expect(page.getByText("作成した書類")).toBeVisible();
    await expect(page.getByRole("button", { name: "書類を作成" })).toBeDisabled();
    await page.goto("/profile/writing/new");
    await expect(page.getByText("デモモードでは書類を作成できません")).toBeVisible();
    for (const path of ["/profile/writing/00000000-0000-4000-8000-000000000000", "/jobs/app-1/interviews/00000000-0000-4000-8000-000000000000"]) {
      expect((await page.goto(path))?.status()).toBe(404);
    }
  });

  test("存在しない企業は404", async ({ page }) => {
    const res = await page.goto("/jobs/does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByText("ページが見つかりません")).toBeVisible();
  });
});

test.describe("AI転職エージェント", () => {
  test("相談例を選ぶと入力欄に入る。デモモードでは送信できない", async ({ page }) => {
    await page.goto("/agent");
    await page.getByRole("radio", { name: "面接対策" }).click();
    await expect(page.getByRole("radio", { name: "面接対策" })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "模擬面接をしてほしい" }).click();
    await expect(page.getByLabel("AIへの相談内容")).toHaveValue("模擬面接をしてほしい");
    // APIキーなし：プロンプトを作って任意のAIに貼り付ける方式
    await expect(page.getByRole("button", { name: "プロンプトを作成" })).toBeDisabled();
    await expect(page.getByText("デモモードではAIと相談できません").first()).toBeVisible();
  });

  test("デモモードでは相談履歴・キャリア分析は空で、分析は実行できない", async ({ page }) => {
    await page.goto("/agent");
    await expect(page.getByText("まだ相談履歴はありません")).toBeVisible();
    await expect(page.getByRole("button", { name: "キャリア分析を実行" })).toBeDisabled();
  });

  test("デモモードではAPI・分析結果画面を利用できない", async ({ page, request }) => {
    const res = await request.post("/api/agent/chat", {
      data: { conversationId: null, mode: "career", message: "テスト" },
    });
    expect(res.status()).toBe(403);
    const bad = await request.post("/api/agent/chat", {
      headers: { "content-type": "text/plain" },
      data: "{}",
    });
    expect(bad.status()).toBe(403);
    const analysis = await page.goto("/agent/analyses/00000000-0000-4000-8000-000000000000");
    expect(analysis?.status()).toBe(404);
  });
});

test.describe("プロフィール・書類（デモモード）", () => {
  test("サンプルを閲覧でき、編集・アップロードはできない", async ({ page }) => {
    await page.goto("/profile");
    await expect(page.getByText("デモモードのため編集・アップロードはできません")).toBeVisible();
    await expect(page.getByRole("button", { name: /編集|追加/ })).toHaveCount(0);

    await page.getByRole("tab", { name: "職歴・学歴" }).click();
    await expect(page.getByText("架空ソフトウェア株式会社")).toBeVisible();

    await page.getByRole("tab", { name: "書類" }).click();
    await expect(page.getByRole("button", { name: "ファイルを選択" })).toBeDisabled();
    await expect(page.getByTestId("document-list").locator(":scope > li")).not.toHaveCount(0);
    // 解析・ダウンロード操作は表示しない
    await expect(page.getByRole("button", { name: /AIで解析/ })).toHaveCount(0);
  });

  test("デモモードでは書類のダウンロード・解析結果画面にアクセスできない", async ({ page, request }) => {
    const id = "00000000-0000-4000-8000-000000000000";
    const download = await request.get(`/profile/documents/${id}/download`, { maxRedirects: 0 });
    expect(download.status()).toBe(404);
    const review = await page.goto(`/profile/documents/${id}/review`);
    expect(review?.status()).toBe(404);
  });
});

test.describe("データ管理（デモモード）", () => {
  test("エクスポート・一括削除は無効で、エクスポートURLも使えない", async ({ page, request }) => {
    await page.goto("/settings");
    await expect(page.getByRole("button", { name: "エクスポート（JSON）" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "すべてのデータを削除" })).toBeDisabled();
    await expect(page.getByText("バックアップについて", { exact: true })).toBeVisible();
    await expect(page.getByText("利用料金について", { exact: true })).toBeVisible();
    const res = await request.get("/settings/export");
    expect(res.status()).toBe(404);
  });
});

test.describe("デモモード・セキュリティ", () => {
  test("ログイン画面はデモモードの案内を表示", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("デモモード（サンプルデータのみ）")).toBeVisible();
  });

  test("セキュリティヘッダーが付与され、検索エンジンにインデックスさせない", async ({ page }) => {
    const res = await page.goto("/");
    const headers = res!.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-powered-by"]).toBeUndefined();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
