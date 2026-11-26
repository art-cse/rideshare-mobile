import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ session: vi.fn(), sql: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("../src/lib/auth", () => ({ authOptions: {} }));
vi.mock("../src/lib/db", () => ({ getSql: () => mocks.sql }));

import { GET, PATCH } from "../src/app/api/njoftimet/route";
import { hapNjoftimin, lexoNjoftimet } from "../src/lib/njoftimet";

const db = new PGlite();
const migration = "migrations/004-notifications.sql";
const login = (id?: string) => mocks.session.mockResolvedValue(id ? { user: { id } } : null);
const accept = (actor = "100", request = 1) => db.query<{ result: string }>(
  "SELECT rideshare_request_action($1,'accept',NULL,$2,NULL) AS result", [actor, request],
).then(result => result.rows[0].result);
const mark = (id: unknown, origin = "http://localhost") => PATCH(new NextRequest(
  "http://localhost/api/njoftimet", { method: "PATCH", headers: { origin }, body: JSON.stringify({ id }) },
));

beforeAll(async () => {
  for (const file of ["schema.sql", "schema-java05.sql", "migrations/001-seat-requests.sql",
    "migrations/002-request-location.sql", "migrations/003-accounts-trips-favorites.sql", migration]) {
    await db.exec(readFileSync(file, "utf8"));
  }
}, 30000);
beforeEach(async () => {
  login();
  mocks.sql.mockImplementation(async (parts: TemplateStringsArray, ...params: unknown[]) => {
    const query = parts.reduce((result, part, index) => result + (index ? `$${index}` : "") + part, "");
    return (await db.query(query, params)).rows;
  });
  await db.exec(`TRUNCATE kerkesat RESTART IDENTITY CASCADE;
    INSERT INTO profilet(github_id,emri,roli) VALUES
      ('100','Shoferi','shofer'),('200','Shofer tjetër','shofer'),('300','Udhëtari','udhetar'),('400','Udhëtar tjetër','udhetar')
      ON CONFLICT DO NOTHING;
    UPDATE udhetimet SET shofer_id='100', vende=2 WHERE id='1';
    UPDATE udhetimet SET shofer_id='100', vende=2 WHERE id='2';
    SELECT rideshare_request_action('300','create','1',NULL,1);
    SELECT rideshare_request_action('300','create','2',NULL,1);`);
});
afterAll(async () => { await db.close(); });

test("acceptance creates one persistent personal notification per request", async () => {
  expect(await accept("200")).toBe("ndaluar");
  login("300");
  expect((await lexoNjoftimet())?.njoftimet).toEqual([]);
  expect(await Promise.all([accept(), accept("100", 2)])).toEqual(["pranuar", "pranuar"]);
  expect(await accept()).toBe("perfunduar");
  await db.exec(readFileSync(migration, "utf8"));
  const rows = (await lexoNjoftimet())?.njoftimet ?? [];
  expect(rows.map(n => n.kerkesa_id)).toEqual(["2", "1"]);
  expect(rows.every(n => n.read_at === null && n.lloji === "accepted")).toBe(true);
  expect(await hapNjoftimin(rows[1].id)).toMatchObject({
    status: "gati", kerkesa: { id: "1", statusi: "accepted", vende_lira: 1 },
  });
  login("400");
  expect((await lexoNjoftimet())?.njoftimet).toEqual([]);
  expect(await hapNjoftimin(rows[1].id)).toEqual({ status: "mungon" });
});

test("private API rejects strangers and keeps the original read timestamp on retry", async () => {
  expect(await accept()).toBe("pranuar");
  const anonymous = await GET();
  expect(anonymous.status).toBe(401);
  expect(anonymous.headers.get("cache-control")).toContain("private, no-store");
  expect((await mark("1")).status).toBe(401);
  login("400");
  expect((await mark("1")).status).toBe(404);
  login("300");
  const inbox = await GET();
  expect(inbox.headers.get("vary")).toBe("Cookie");
  const { njoftimet: [notification] } = await inbox.json();
  expect(notification.read_at).toBeNull();
  expect((await mark(notification.id, "https://other.invalid")).status).toBe(403);
  expect((await mark("9223372036854775808")).status).toBe(400);
  const first = await (await mark(notification.id)).json();
  expect(first.readAt).toBeTruthy();
  expect(await (await mark(notification.id)).json()).toEqual(first);
  expect((await lexoNjoftimet())?.njoftimet[0].read_at).toBe(first.readAt);
  expect(await hapNjoftimin(notification.id)).toMatchObject({ kerkesa: { vende_lira: 1, statusi: "accepted" } });
});

test("notification insert failure rolls back acceptance and seat deduction", async () => {
  await db.exec("ALTER TABLE njoftimet ADD CONSTRAINT test_refusal CHECK (lloji <> 'accepted')");
  try {
    await expect(accept()).rejects.toThrow("test_refusal");
    const { rows } = await db.query("SELECT k.statusi,u.vende FROM kerkesat k JOIN udhetimet u ON u.id=k.udhetimi_id WHERE k.id=1");
    expect(rows[0]).toEqual({ statusi: "pending", vende: 2 });
    expect((await db.query("SELECT id FROM njoftimet")).rows).toEqual([]);
  } finally {
    await db.exec("ALTER TABLE njoftimet DROP CONSTRAINT test_refusal");
  }
  expect(await accept()).toBe("pranuar");
});

test("failed read write leaves the notification unread and retry works", async () => {
  expect(await accept()).toBe("pranuar");
  login("300");
  const id = (await lexoNjoftimet())!.njoftimet[0].id;
  await db.exec("ALTER TABLE njoftimet ADD CONSTRAINT test_read_failure CHECK (read_at IS NULL)");
  try {
    expect((await mark(id)).status).toBe(503);
    expect((await lexoNjoftimet())?.njoftimet[0].read_at).toBeNull();
    expect(await hapNjoftimin(id)).toMatchObject({ status: "gati", readAt: null });
  } finally {
    await db.exec("ALTER TABLE njoftimet DROP CONSTRAINT test_read_failure");
  }
  expect((await mark(id)).status).toBe(200);
});
