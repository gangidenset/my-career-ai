import { expect, test } from "@playwright/test";

const PAGES = [
  { path: "/", heading: "ホーム" },
  { path: "/agent", heading: "AI転職エージェント" },
  { path: "/jobs", heading: "求人・企業管理" },
  { path: "/profile", heading: "プロフィール・書類管理" },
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
    for (const path of ["/", "/jobs", "/jobs/app-1", "/profile"]) {
      await page.goto(path);
      await expect(page.getByTestId("sample-data-notice").first()).toBeVisible();
    }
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

  test("存在しない企業は404", async ({ page }) => {
    const res = await page.goto("/jobs/does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByText("ページが見つかりません")).toBeVisible();
  });
});

test.describe("AI転職エージェント", () => {
  test("相談例を選ぶと入力欄に入る。送信はPhase 3まで無効", async ({ page }) => {
    await page.goto("/agent");
    await page.getByRole("radio", { name: "面接対策" }).click();
    await expect(page.getByRole("radio", { name: "面接対策" })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "模擬面接をしてほしい" }).click();
    await expect(page.getByLabel("AIへの相談内容")).toHaveValue("模擬面接をしてほしい");
    await expect(page.getByRole("button", { name: /送信/ })).toBeDisabled();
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
