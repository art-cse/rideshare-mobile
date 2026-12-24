import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { Pool } from "pg";
import { readFileSync } from "node:fs";

const inbox = "/api/njoftimet";
const origin = "http://localhost:3002";
const count = (page: Page) => page.getByTestId("unread-count");
const toast = (page: Page) => page.getByTestId("notification-toast");
const history = (page: Page) => page.locator("[data-notification-id]");
const openHistory = (page: Page) => page.getByRole("link", { name: /^Njoftimet · / }).click();

async function login(context: BrowserContext, id: string) {
  await context.clearCookies();
  const value = await encode({
    secret: "local-request-workflow-test-only-not-for-deployment",
    token: { sub: id, name: "Llogari prove" },
  });
  await context.addCookies([{ name: "next-auth.session-token", value, url: origin, httpOnly: true }]);
}

// page.route() does not see requests from a page that a service worker controls, so simulated
// server failures would be skipped at random. The offline cache itself is tested in pwa.spec.ts.
test.describe("Java 11 — two independent sessions on local PostgreSQL", () => {
  test.use({ serviceWorkers: "block" });
  test.skip(process.env.RIDESHARE_LOCAL_POSTGRES !== "1", "Local PostgreSQL only");
  test.describe.configure({ mode: "serial", timeout: 55_000 });
  let db: Pool;

  test.beforeAll(async ({ baseURL }) => {
    if (baseURL !== origin) throw new Error("Local target only");
    db = new Pool({ connectionString: "postgresql://rideshare_test:local-test-only@127.0.0.1:55432/rideshare_test" });
    for (const file of ["schema.sql", "schema-java05.sql", "migrations/001-seat-requests.sql",
      "migrations/002-request-location.sql", "migrations/003-accounts-trips-favorites.sql", "migrations/004-notifications.sql", "migrations/005-request-meeting-point.sql", "migrations/006-request-acceptance.sql"]) {
      await db.query(readFileSync(file, "utf8"));
    }
  });
  test.beforeEach(async () => {
    await db.query(`TRUNCATE kerkesat RESTART IDENTITY CASCADE;
      INSERT INTO profilet(github_id,emri,roli) VALUES
        ('710','Shoferi provë','shofer'),('730','Udhëtari provë','udhetar'),('740','Udhëtar tjetër','udhetar')
        ON CONFLICT DO NOTHING;
      INSERT INTO udhetimet(id,nisja,destinacioni,ora,vendtakimi,vende,shofer_id) VALUES
        ('w11-a','Qyteti A','AAB','08:00','Stacioni A',2,'710'),
        ('w11-b','Qyteti B','AAB','09:00','Stacioni B',2,'710')
        ON CONFLICT(id) DO UPDATE SET vende=2;
      SELECT rideshare_request_action('730','create','w11-a',NULL,1);
      SELECT rideshare_request_action('730','create','w11-b',NULL,1);`);
  });
  test.afterAll(async () => {
    if (!db) return;
    await db.query("DELETE FROM kerkesat WHERE udhetimi_id IN ('w11-a','w11-b'); DELETE FROM udhetimet WHERE id IN ('w11-a','w11-b');");
    await db.end();
  });

  async function driverAccept(page: Page, id: string) {
    await page.locator(`[data-request-id="${id}"]:visible`).getByRole("button", { name: "Prano kërkesën" }).click();
    await expect(page.locator(`[data-request-id="${id}"]:visible`).filter({ hasText: "U pranua" })).toBeVisible();
  }

  test("1 and 2: acceptance, correct request, server-confirmed read and history after refresh", async ({ page, context, browser, baseURL }) => {
    const driver = await browser.newContext({ baseURL, viewport: page.viewportSize() ?? undefined });
    try {
      await login(driver, "710");
      await login(context, "730");
      const d = await driver.newPage();
      await Promise.all([page.goto("/kerkesat"), d.goto("/shofer")]);
      await expect(count(page)).toHaveText("0");
      await expect(count(d)).toHaveText("0");
      await driverAccept(d, "1");
      await expect(count(page)).toHaveText("1", { timeout: 15_000 });
      await expect(toast(page)).toContainText("Shoferi e pranoi kërkesën tënde");
      await expect(count(d)).toHaveText("0");
      const { rows } = await db.query("SELECT id::text,kerkesa_id::text,read_at FROM njoftimet");
      expect(rows).toEqual([{ id: "1", kerkesa_id: "1", read_at: null }]);
      await openHistory(page);
      await expect(history(page)).toContainText("I palexuar");
      let release!: () => void;
      const hold = new Promise<void>(resolve => { release = resolve; });
      await page.route(`**${inbox}`, async route => {
        if (route.request().method() === "PATCH") await hold;
        await route.continue();
      });
      try {
        await history(page).getByRole("link", { name: "Hap kërkesën K-1" }).click();
        await expect(page.getByRole("heading", { name: "Kërkesa K-1" })).toBeVisible();
        await expect(page.getByText("Po ruajmë leximin…")).toBeVisible();
        await expect(count(page)).toHaveText("1");
      } finally { release(); }
      await expect(count(page)).toHaveText("0");
      await expect(page.getByTestId("remaining-seats")).toHaveText("1");
      await page.getByRole("link", { name: "Kthehu te njoftimet" }).click();
      await expect(page).toHaveURL(/\/njoftimet$/);
      await expect(history(page)).toContainText("I lexuar");
      await page.reload();
      await expect(history(page)).toContainText("I lexuar");
      await expect(count(page)).toHaveText("0");
      await expect(toast(page)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally { await driver.close(); }
  });

  test("3: offline recovery delivers one toast, two more reads stay quiet", async ({ page, context, browser, baseURL }) => {
    const driver = await browser.newContext({ baseURL, viewport: page.viewportSize() ?? undefined });
    try {
      await login(driver, "710");
      await login(context, "730");
      const d = await driver.newPage();
      await Promise.all([page.goto("/njoftimet"), d.goto("/shofer")]);
      await expect(page.getByText("Ende pa njoftime.")).toBeVisible();
      await context.setOffline(true);
      await expect(page.getByText(/Po rilidhemi/)).toBeVisible();
      await driverAccept(d, "2");
      await expect(count(page)).toHaveText("0");
      await expect(toast(page)).toHaveCount(0);
      await context.setOffline(false);
      await expect(count(page)).toHaveText("1", { timeout: 15_000 });
      await expect(toast(page)).toContainText("Shoferi e pranoi kërkesën tënde");
      await toast(page).getByRole("button", { name: "Mbyll" }).click();
      for (let i = 0; i < 2; i++) {
        const nextRead = page.waitForResponse(r => r.url().endsWith(inbox) && r.request().method() === "GET" && r.ok());
        await page.evaluate(() => window.dispatchEvent(new Event("online")));
        await nextRead;
        await expect(count(page)).toHaveText("1");
      }
      await expect(toast(page)).toHaveCount(0);
      expect((await db.query("SELECT id::text,kerkesa_id::text FROM njoftimet")).rows).toEqual([{ id: "1", kerkesa_id: "2" }]);
      await page.reload();
      await expect(history(page)).toHaveCount(1);
      await expect(toast(page)).toHaveCount(0);
    } finally { await driver.close(); }
  });

  test("parallel acceptances, recipient isolation, database failure and retry", async ({ page, context, browser, baseURL }) => {
    await login(context, "730");
    await page.goto("/njoftimet");
    await expect(count(page)).toHaveText("0");
    const submit = (id: number) => db.query("SELECT rideshare_request_action('710','accept',NULL,$1,NULL) AS result", [id]);
    const results = await Promise.all([submit(1), submit(2), submit(1)]);
    expect(results.map(r => r.rows[0].result).sort()).toEqual(["perfunduar", "pranuar", "pranuar"]);
    await expect(count(page)).toHaveText("2", { timeout: 15_000 });
    await expect(history(page)).toHaveCount(2);
    await expect(toast(page)).toContainText("2 njoftime të reja");
    const foreign = await browser.newContext({ baseURL });
    try {
      await login(foreign, "740");
      const response = await foreign.request.get(inbox);
      expect(response.headers()["cache-control"]).toContain("private, no-store");
      expect((await response.json()).njoftimet).toEqual([]);
      expect((await foreign.request.get("/njoftimet/1")).status()).toBe(404);
      expect((await foreign.request.patch(inbox, { headers: { origin }, data: { id: "1" } })).status()).toBe(404);
      await foreign.clearCookies();
      expect((await foreign.request.get(inbox)).status()).toBe(401);
    } finally { await foreign.close(); }

    await db.query("ALTER TABLE njoftimet ADD CONSTRAINT test_read_refusal CHECK (read_at IS NULL)");
    try {
      await history(page).getByRole("link", { name: "Hap kërkesën K-1" }).click();
      await expect(page.getByRole("heading", { name: "Kërkesa K-1" })).toBeVisible();
      await expect(page.getByRole("alert").filter({ hasText: "Leximi nuk u ruajt" })).toBeVisible();
      await expect(count(page)).toHaveText("2");
      expect((await db.query("SELECT read_at FROM njoftimet WHERE kerkesa_id=1")).rows[0].read_at).toBeNull();
    } finally {
      await db.query("ALTER TABLE njoftimet DROP CONSTRAINT test_read_refusal");
    }
    await page.getByRole("button", { name: "Riprovo shënimin" }).click();
    await expect(count(page)).toHaveText("1");
    await login(context, "740");
    await page.evaluate(() => window.dispatchEvent(new StorageEvent("storage", { key: "nextauth.message" })));
    await expect(page.getByRole("heading", { name: "Kërkesa K-1" })).toHaveCount(0);
    await expect(count(page)).toHaveText("0");
  });
});
