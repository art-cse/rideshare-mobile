import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { hashPassword } from "../src/lib/password";

const remoteTestDB = process.env.WEEK12_TEST_DATABASE_URL;
const local = process.env.RIDESHARE_LOCAL_POSTGRES === "1";
const origin = remoteTestDB ? "http://localhost:3012" : "http://localhost:3002";
const run = "w12-" + randomUUID().slice(0, 8);
const driverId = "local:" + randomUUID();
const sessions: BrowserContext[] = [];
const accountIds: string[] = [];
const trips: string[] = [];
let db: Pool;
let driver: Page, otherDriver: Page, first: Page, second: Page, guest: Page;

test.describe("Java 12 — real booking forms and PostgreSQL", () => {
  test.skip(!local && !remoteTestDB, "Requires the isolated Week 12 database or local PostgreSQL fixture");
  test.describe.configure({ mode: "serial", timeout: 120_000 });

  test.beforeAll(async ({ browser, baseURL }) => {
    if (baseURL !== origin) throw new Error("Week 12 requires its loopback application");
    if (remoteTestDB && !/^\/rideshare_w12_[a-z0-9_]+$/.test(new URL(remoteTestDB).pathname)) {
      throw new Error("An isolated rideshare_w12_ database is required");
    }
    db = new Pool({ connectionString: remoteTestDB ??
      "postgresql://rideshare_test:local-test-only@127.0.0.1:55432/rideshare_test" });
    const password = randomUUID();
    const hash = await hashPassword(password);
    const pages: Page[] = [];
    for (const role of ["shofer", "shofer", "udhetar", "udhetar", "guest"]) {
      // Native HTML forms expose the same Server Actions even after a button disappears on reread.
      const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
      sessions.push(context);
      pages.push(await context.newPage());
      if (role === "guest") continue;
      const id = pages.length === 1 ? driverId : "local:" + randomUUID();
      const username = run.replace("-", "_") + "_" + pages.length;
      await db.query("INSERT INTO profilet(github_id,emri,roli) VALUES ($1,$2,$3)", [id, username, role]);
      accountIds.push(id);
      await db.query("INSERT INTO local_accounts(profile_id,username,password_hash) VALUES ($1,$2,$3)", [id, username, hash]);
      const { csrfToken } = await (await context.request.get("/api/auth/csrf")).json();
      await context.request.post("/api/auth/callback/credentials", { form: { csrfToken, username, password, json: "true" } });
      expect((await (await context.request.get("/api/auth/session")).json()).user.id).toBe(id);
    }
    [driver, otherDriver, first, second, guest] = pages;
  });

  test.afterAll(async () => {
    await Promise.all(sessions.map(context => context.close()));
    if (!db) return;
    try {
      await db.query("DELETE FROM kerkesat WHERE udhetimi_id=ANY($1)", [trips]);
      await db.query("DELETE FROM udhetimet WHERE id=ANY($1)", [trips]);
      await db.query("DELETE FROM local_accounts WHERE profile_id=ANY($1)", [accountIds]);
      await db.query("DELETE FROM profilet WHERE github_id=ANY($1)", [accountIds]);
    } finally { await db.end(); }
  });

  async function trip(suffix: string, seats: number) {
    const id = run + "-" + suffix;
    await db.query(`INSERT INTO udhetimet(id,nisja,destinacioni,ora,vendtakimi,vende,shofer_id)
      VALUES ($1,'Test','AAB','08:00','Stacioni',$2,$3)`, [id, seats, driverId]);
    trips.push(id);
    return id;
  }
  async function requestSeat(passenger: Page, tripId: string) {
    await passenger.goto("/udhetimi/" + tripId + "/kerko");
    await passenger.getByRole("button", { name: "Dërgo kërkesën" }).click();
    await expect(passenger).toHaveURL(/\/kerkesat\?m=derguar$/);
    const link = passenger.locator("article").filter({ has: passenger.locator(`a[href="/udhetimi/${tripId}"]`) });
    const id = await link.getAttribute("data-request-id");
    if (!id) throw new Error("The saved request has no ID");
    return id;
  }
  async function acceptForm(id: string) {
    await driver.goto("/shofer");
    const form = driver.locator(`article[data-request-id="${id}"] form`).filter({ hasText: "Prano kërkesën" });
    return form.evaluate(f => Object.fromEntries(new FormData(f as HTMLFormElement)) as Record<string, string>);
  }
  async function submit(page: Page, form: Record<string, string>) {
    const response = await page.request.post("/shofer", { multipart: form, headers: { origin }, maxRedirects: 0 });
    expect(response.status()).toBe(303);
    return new URL(response.headers().location, origin).searchParams.get("m");
  }
  async function read(tripId: string) {
    return (await db.query(`SELECT k.id::text,k.statusi,u.vende,
      (SELECT count(*)::int FROM njoftimet n WHERE n.kerkesa_id=k.id) AS notices
      FROM udhetimet u JOIN kerkesat k ON k.udhetimi_id=u.id WHERE u.id=$1 ORDER BY k.id`, [tripId])).rows;
  }
  async function reread(page: Page, id: string, accepted: boolean, seats: number) {
    await page.goto(page === driver ? "/shofer" : "/kerkesat");
    const card = page.locator(`article[data-request-id="${id}"]`);
    await expect(card).toContainText(accepted ? "U pranua" : "Në pritje");
    await expect(card.getByTestId("remaining-seats")).toHaveText(String(seats));
  }

  test("valid acceptance and replay", async () => {
    const t = await trip("valid", 2);
    const id = await requestSeat(first, t);
    const form = await acceptForm(id);
    await reread(driver, id, false, 2);
    expect(await submit(driver, form)).toBe("pranuar");
    await reread(first, id, true, 1);
    await reread(driver, id, true, 1);
    expect(await submit(driver, form)).toBe("perfunduar");
    expect(await read(t)).toEqual([{ id, statusi: "accepted", vende: 1, notices: 1 }]);
    console.info(t, id, "pranuar, perfunduar", await read(t));
  });

  test("invalid ID, authentication, ownership and failed write leave the booking unchanged", async () => {
    const t = await trip("denied", 2);
    const id = await requestSeat(first, t);
    const form = await acceptForm(id);
    const before = [{ id, statusi: "pending", vende: 2, notices: 0 }];
    for (const [page, input, expected] of [
      [first, { ...form, role: "shofer", ownerId: driverId, vende: "8" }, "ndaluar"],
      [otherDriver, form, "ndaluar"], [guest, form, "hyr"],
      [driver, { ...form, id: "K-invalid" }, "fushe"],
      [driver, { ...form, id: "9223372036854775808" }, "fushe"],
    ] as const) {
      expect(await submit(page, input)).toBe(expected);
      expect(await read(t)).toEqual(before);
    }
    // The fixture-specific constraint fails after the trip update. PostgreSQL must undo it.
    const constraint = "w12_" + run.slice(4);
    await db.query(`ALTER TABLE kerkesat ADD CONSTRAINT ${constraint} CHECK
      (udhetimi_id <> '${t}' OR statusi <> 'accepted') NOT VALID`);
    try {
      expect(await submit(driver, form)).toBe("databaza");
      expect(await read(t)).toEqual(before);
    } finally { await db.query(`ALTER TABLE kerkesat DROP CONSTRAINT ${constraint}`); }
    await reread(first, id, false, 2);
    console.info(t, id, "ndaluar, ndaluar, hyr, fushe, fushe, databaza", await read(t));
  });

  test("overlapping acceptances in both orders, followed by a retry at zero seats", async () => {
    for (const reverse of [false, true]) {
      const t = await trip(reverse ? "reverse" : "forward", 1);
      const ids = [await requestSeat(first, t), await requestSeat(second, t)];
      const forms = [await acceptForm(ids[0]), await acceptForm(ids[1])];
      const order = reverse ? [1, 0] : [0, 1];
      const gate = await db.connect();
      let requests: Promise<(string | null)[]> | undefined;
      try {
        await gate.query("BEGIN");
        await gate.query("SELECT id FROM udhetimet WHERE id=$1 FOR UPDATE", [t]);
        requests = Promise.all(order.map(i => submit(driver, forms[i])));
        // The two server calls must both be waiting inside PostgreSQL before the gate opens.
        await expect.poll(async () => (await db.query(`SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE datname=current_database() AND wait_event_type='Lock' AND state='active'
          AND query ILIKE '%SELECT public.rideshare_request_action(%'`)).rows[0].n, { timeout: 20_000 }).toBe(2);
      } finally {
        try { await gate.query("ROLLBACK"); } finally { gate.release(); }
        await requests;
      }
      const results = (await requests)!;
      expect([...results].sort()).toEqual(["pa_vende", "pranuar"]);
      const winner = order[results.indexOf("pranuar")];
      const expected = ids.map((id, i) => ({ id, statusi: i === winner ? "accepted" : "pending", vende: 0, notices: Number(i === winner) }));
      expect(await read(t)).toEqual(expected);
      await reread(first, ids[0], winner === 0, 0);
      await reread(second, ids[1], winner === 1, 0);
      expect(await submit(driver, forms[1 - winner])).toBe("pa_vende");
      expect(await read(t)).toEqual(expected);
      console.info(t, "submitted", order.map(i => ids[i]), "two PostgreSQL lock waiters", results, expected);
    }
  });
});
