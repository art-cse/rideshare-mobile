// Java 14 — the three required acceptance cases. Each case asserts the returned result code
// and re-reads the persisted state. Runs on PGlite by default and on isolated PostgreSQL
// with RIDESHARE_LOCAL_POSTGRES=1 (never DATABASE_URL). Server Actions return application
// codes, not HTTP: "pranuar" = success, "pa_vende" ≈ 409 conflict, "ndaluar" ≈ 403 forbidden.
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";

const mocks = vi.hoisted(() => ({ session: vi.fn(), sql: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("../src/lib/auth", () => ({ authOptions: {} }));
vi.mock("../src/lib/db", () => ({ getSql: () => mocks.sql }));
import { veproKerkesen } from "../src/lib/kerkesat";

const pool = process.env.RIDESHARE_LOCAL_POSTGRES === "1"
  ? new Pool({ connectionString: "postgresql://rideshare_test:local-test-only@127.0.0.1:55432/rideshare_test" }) : null;
const memory = pool ? null : new PGlite();
const q = async (text: string, values: unknown[] = []) =>
  (pool ? (await pool.query(text, values)).rows : (await memory!.query<Record<string, unknown>>(text, values)).rows) as Record<string, unknown>[];
const exec = async (text: string) => { if (pool) await pool.query(text); else await memory!.exec(text); };

// Fictional actors from the course example: Dritoni drives U7, Beni drives U9, Arta and Lira are passengers.
const DRITONI = "7001", BENI = "9001", ARTA = "7101", LIRA = "7102";
const as = (id: string) => mocks.session.mockResolvedValue({ user: { id, name: `Test ${id}` } });
const seats = async (trip = "U7") => Number((await q("SELECT vende FROM udhetimet WHERE id=$1", [trip]))[0].vende);
const statusOf = async (id: string) => (await q("SELECT statusi FROM kerkesat WHERE id=$1", [id]))[0].statusi;
async function request(passenger: string) {
  as(passenger);
  expect(await veproKerkesen("create", "U7", "1")).toBe("derguar");
  return String((await q("SELECT id FROM kerkesat WHERE udhetari_id=$1 AND udhetimi_id='U7'", [passenger]))[0].id);
}

beforeAll(async () => {
  for (const file of ["schema.sql", "schema-java05.sql", "migrations/001-seat-requests.sql", "migrations/002-request-location.sql",
    "migrations/003-accounts-trips-favorites.sql", "migrations/004-notifications.sql", "migrations/005-request-meeting-point.sql", "migrations/006-request-acceptance.sql"])
    await exec(readFileSync(file, "utf8"));
}, 30_000);
beforeEach(async () => {
  mocks.session.mockReset();
  mocks.sql.mockReset().mockImplementation(async (strings: TemplateStringsArray, ...values: unknown[]) =>
    q(strings.reduce((s, part, i) => s + (i ? `$${i}` : "") + part, ""), values));
  await exec(`TRUNCATE kerkesat RESTART IDENTITY CASCADE;
    INSERT INTO profilet(github_id,emri,roli) VALUES ('${DRITONI}','Dritoni','shofer'),('${BENI}','Beni','shofer'),
      ('${ARTA}','Arta','udhetar'),('${LIRA}','Lira','udhetar') ON CONFLICT(github_id) DO UPDATE SET roli=EXCLUDED.roli;
    INSERT INTO udhetimet(id,nisja,destinacioni,ora,vendtakimi,vende,shofer_id) VALUES
      ('U7','Gjilan','AAB','08:00','Stacioni',1,'${DRITONI}'),('U9','Ferizaj','AAB','08:30','Qendra',3,'${BENI}')
    ON CONFLICT(id) DO UPDATE SET vende=EXCLUDED.vende, shofer_id=EXCLUDED.shofer_id, aktiv=true;`);
});
afterAll(async () => {
  await exec("TRUNCATE kerkesat RESTART IDENTITY CASCADE; DELETE FROM udhetimet WHERE id IN ('U7','U9')");
  await pool?.end(); await memory?.close();
});

test("Rasti 1 · pranimi i vlefshëm: K2 e pranuar dhe 0 vende", async () => {
  const k2 = await request(ARTA);
  expect(await seats()).toBe(1);
  as(DRITONI);
  expect(await veproKerkesen("accept", k2)).toBe("pranuar");
  expect(await statusOf(k2)).toBe("accepted");
  expect(await seats()).toBe(0);
});

test("Rasti 2 · vendi i fundit është zënë: K2 merr konflikt dhe mbetet në pritje", async () => {
  const k1 = await request(LIRA);
  const k2 = await request(ARTA);
  as(DRITONI);
  expect(await veproKerkesen("accept", k1)).toBe("pranuar");
  expect(await seats()).toBe(0);
  expect(await veproKerkesen("accept", k2)).toBe("pa_vende");
  expect(await statusOf(k2)).toBe("pending");
  expect(await statusOf(k1)).toBe("accepted");
  expect(await seats()).toBe(0);
});

test("Rasti 3 · shoferi tjetër nuk ka leje: Beni (U9) nuk pranon K2 në U7", async () => {
  const k2 = await request(ARTA);
  as(BENI);
  expect(await veproKerkesen("accept", k2)).toBe("ndaluar");
  expect(await statusOf(k2)).toBe("pending");
  expect(await seats()).toBe(1);
  expect(await seats("U9")).toBe(3);
});
