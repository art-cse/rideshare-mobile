import { test, expect as baseExpect, type BrowserContext } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { Pool } from "pg";
import { readFileSync } from "node:fs";
const expect = baseExpect.configure({ timeout: 15000 });
const origin = "http://localhost:3002";

// Java 13 regression after the layout-shift fix: list → details → request → accept → 0 seats,
// idempotent repeat, privacy, notification and synchronization. Fictional data on local PostgreSQL only.
test.describe("Java 13 — booking regression after the performance change", () => {
  test.use({ serviceWorkers: "block" });
  test.skip(process.env.RIDESHARE_LOCAL_POSTGRES !== "1", "Requires isolated local PostgreSQL");
  test.describe.configure({ mode: "serial", timeout: 60000 });
  let pool: Pool;
  test.beforeAll(async ({ baseURL }) => {
    if (baseURL !== origin) throw new Error("Local target only");
    pool = new Pool({ connectionString: "postgresql://rideshare_test:local-test-only@127.0.0.1:55432/rideshare_test" });
    for (const file of ["schema.sql", "schema-java05.sql", "migrations/001-seat-requests.sql", "migrations/002-request-location.sql",
      "migrations/003-accounts-trips-favorites.sql", "migrations/004-notifications.sql", "migrations/005-request-meeting-point.sql", "migrations/006-request-acceptance.sql"])
      await pool.query(readFileSync(file, "utf8"));
  });
  test.beforeEach(async () => {
    await pool.query(`DELETE FROM kerkesat WHERE udhetimi_id='w13-gjilan';
      INSERT INTO profilet(github_id,emri,roli) VALUES('1310','Elira Shofere','shofer'),('1320','Genti Udhetar','udhetar'),('1330','Udhetar Tjeter','udhetar')
        ON CONFLICT(github_id) DO UPDATE SET roli=EXCLUDED.roli;
      INSERT INTO udhetimet(id,nisja,destinacioni,ora,vendtakimi,vende,shofer_id) VALUES('w13-gjilan','Gjilan','AAB','08:00','Stacioni Gjilan',1,'1310')
        ON CONFLICT(id) DO UPDATE SET vende=1,aktiv=true,shofer_id='1310';`);
  });
  test.afterAll(async () => {
    if (pool) { await pool.query("DELETE FROM kerkesat WHERE udhetimi_id='w13-gjilan'; DELETE FROM udhetimet WHERE id='w13-gjilan'"); await pool.end(); }
  });
  async function login(context: BrowserContext, id: string) {
    const token = await encode({ secret: "local-request-workflow-test-only-not-for-deployment", token: { sub: id, name: `Test ${id}` }, maxAge: 3600 });
    await context.addCookies([{ name: "next-auth.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" }]);
  }

  test("list → details → request → accept: both sessions show 0 seats, repeat keeps 0, privacy and notification hold", async ({ browser }, info) => {
    const width = Number(info.project.name.split("-")[1]) || 390;
    const opts = { baseURL: origin, viewport: { width, height: 844 }, serviceWorkers: "block" as const };
    const passenger = await browser.newContext(opts), driver = await browser.newContext(opts), stranger = await browser.newContext(opts);
    try {
      await login(passenger, "1320"); await login(driver, "1310"); await login(stranger, "1330");
      const p = await passenger.newPage(), d = await driver.newPage();
      // 1–2: open the list, find the trip, open the details.
      await p.goto("/");
      const all = await p.locator(".trip-card").count();
      await p.getByLabel("Qyteti i nisjes").selectOption("Gjilan");
      await p.getByRole("button", { name: "Kërko", exact: true }).click();
      await expect(p).toHaveURL(/\?nisja=Gjilan$/);
      await expect(p.getByRole("status").filter({ hasText: "nga Gjilan" })).toContainText("1 udhëtim nga Gjilan");
      await expect(p.locator(".trip-card")).toHaveCount(1);
      expect(all).toBeGreaterThan(1);
      const card = p.locator(".trip-card", { hasText: "Gjilan" });
      await expect(card).toContainText("Vende të lira: 1");
      await card.getByRole("link", { name: "Shiko detajet" }).click();
      await expect(p).toHaveURL(/\/udhetimi\/w13-gjilan$/);
      // 3: request a seat.
      await p.getByRole("link", { name: "Kërko vend" }).click();
      await expect(p.getByTestId("trip-seats")).toHaveText("1");
      await p.getByRole("button", { name: "Dërgo kërkesën" }).click();
      await expect(p).toHaveURL(/m=derguar/);
      const id = String((await pool.query("SELECT id FROM kerkesat WHERE udhetimi_id='w13-gjilan' AND udhetari_id='1320'")).rows[0].id);
      const row = p.locator(`[data-request-id="${id}"]:visible`);
      await expect(row).toContainText("Në pritje");
      // 4: the owner accepts; 5: both sessions show 0 without a manual refresh (polling).
      await d.goto("/shofer");
      await d.locator(`[data-request-id="${id}"]:visible`).getByRole("button", { name: "Prano kërkesën" }).click();
      await expect(row).toContainText("U pranua");
      await expect(row.getByTestId("remaining-seats")).toHaveText("0");
      await expect(d.locator(`[data-request-id="${id}"]:visible`).getByTestId("remaining-seats")).toHaveText("0");
      // 6: repeating the acceptance does not consume another seat.
      expect((await pool.query("SELECT rideshare_request_action('1310','accept',NULL,$1,NULL) AS r", [id])).rows[0].r).toBe("perfunduar");
      expect((await pool.query("SELECT vende FROM udhetimet WHERE id='w13-gjilan'")).rows[0].vende).toBe(0);
      // 7: another passenger cannot retrieve the private request.
      const other = await (await stranger.request.get("/api/gjendja")).json();
      expect(other.kerkesat.map((k: { id: string }) => k.id)).not.toContain(id);
      expect((await (await stranger.request.get("/api/njoftimet")).json()).njoftimet).toEqual([]);
      // 8: the passenger receives exactly one notification for this request.
      await expect(p.getByTestId("unread-count")).not.toHaveText("0");
      const mine = (await (await passenger.request.get("/api/njoftimet")).json()).njoftimet.filter((n: { kerkesa_id: string }) => n.kerkesa_id === id);
      expect(mine).toHaveLength(1);
      // 9: the reserved bell row keeps <main> at the same position after the bell appears.
      await p.goto("/");
      const top = await p.locator("main").evaluate(el => el.getBoundingClientRect().top);
      await expect(p.getByTestId("unread-count")).toBeVisible();
      expect(await p.locator("main").evaluate(el => el.getBoundingClientRect().top)).toBe(top);
      await expect(p.locator(".trip-card", { hasText: "Gjilan" })).toContainText("Vende të lira: 0");
    } finally { await passenger.close(); await driver.close(); await stranger.close(); }
  });
});
