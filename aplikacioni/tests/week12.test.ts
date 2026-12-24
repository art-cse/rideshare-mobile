// Java 12 — server-side validation and reservation security against an isolated, real PostgreSQL.
// Runs only with RIDESHARE_LOCAL_POSTGRES=1 (fixed localhost database, never DATABASE_URL/Neon).
// Concurrency is proven with independent pool connections that demonstrably overlap on the trip lock.
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { Pool } from "pg";

const mocks = vi.hoisted(() => ({ session: vi.fn(), sql: vi.fn(), redirect: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("../src/lib/auth", () => ({ authOptions: {} }));
vi.mock("../src/lib/db", () => ({ getSql: () => mocks.sql }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
import { veproKerkesen, lexoKerkesat } from "../src/lib/kerkesat";
import { pranoKerkesen } from "../src/app/kerkesat/actions";

const real = process.env.RIDESHARE_LOCAL_POSTGRES === "1";
const pool = real ? new Pool({ connectionString: "postgresql://rideshare_test:local-test-only@127.0.0.1:55432/rideshare_test", max: 12 }) : null;
const q = async (text: string, values: unknown[] = []) => (await pool!.query(text, values)).rows as Record<string, unknown>[];
const evidence: Record<string, unknown> = {};

// Fictional actors: owner driver, unrelated driver, two passengers.
const OWNER = "1201", OTHER_DRIVER = "1202", P1 = "1301", P2 = "1302";
const as = (id: string | null) => mocks.session.mockResolvedValue(id ? { user: { id, name: `Test ${id}` } } : null);
const asOnce = (id: string) => mocks.session.mockResolvedValueOnce({ user: { id, name: `Test ${id}` } });
const seats = async (trip: string) => Number((await q("SELECT vende FROM udhetimet WHERE id=$1", [trip]))[0].vende);
const statusOf = async (id: string) => (await q("SELECT statusi FROM kerkesat WHERE id=$1", [id]))[0]?.statusi;
const notices = async (id: string) => Number((await q("SELECT count(*) FROM njoftimet WHERE kerkesa_id=$1", [id]))[0].count);
const snapshot = () => q(`SELECT
  (SELECT json_agg(json_build_object('id',id,'statusi',statusi,'vende',vende) ORDER BY id) FROM kerkesat) AS kerkesat,
  (SELECT json_agg(json_build_object('id',id,'vende',vende,'shofer',shofer_id) ORDER BY id) FROM udhetimet WHERE id LIKE 'w12-%') AS udhetimet,
  (SELECT count(*) FROM njoftimet) AS njoftimet`).then(r => r[0]);
async function newRequest(passenger: string, trip: string, count = "1") {
  as(passenger); const result = await veproKerkesen("create", trip, count);
  expect(result).toBe("derguar");
  return String((await q("SELECT id FROM kerkesat WHERE udhetari_id=$1 AND udhetimi_id=$2 AND statusi='pending'", [passenger, trip]))[0].id);
}
// Holds the trip row lock so that both competing acceptances must be in flight at the same time.
async function overlapping(trip: string, calls: (() => Promise<string>)[]) {
  const blocker = await pool!.connect();
  try {
    await blocker.query("BEGIN");
    await blocker.query("SELECT 1 FROM udhetimet WHERE id=$1 FOR UPDATE", [trip]);
    const running = calls.map(call => call());
    await expect.poll(async () => Number((await q(`SELECT count(*) FROM pg_stat_activity
      WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%rideshare_request_action%'`))[0].count),
      { timeout: 10_000 }).toBe(calls.length);
    const waiting = calls.length;
    await blocker.query("COMMIT");
    return { results: await Promise.all(running), waiting };
  } finally { await blocker.query("ROLLBACK").catch(() => {}); blocker.release(); }
}

describe.skipIf(!real)("Java 12 — server security on isolated PostgreSQL", () => {
  beforeAll(async () => {
    for (const file of ["schema.sql", "schema-java05.sql", "migrations/001-seat-requests.sql", "migrations/002-request-location.sql",
      "migrations/003-accounts-trips-favorites.sql", "migrations/004-notifications.sql", "migrations/005-request-meeting-point.sql", "migrations/006-request-acceptance.sql"])
      await q(readFileSync(file, "utf8"));
  }, 30_000);
  beforeEach(async () => {
    mocks.session.mockReset(); mocks.redirect.mockReset().mockImplementation((url: string) => { throw Object.assign(new Error("NEXT_REDIRECT"), { url }); });
    mocks.sql.mockReset().mockImplementation(async (strings: TemplateStringsArray, ...values: unknown[]) =>
      q(strings.reduce((s, part, i) => s + (i ? `$${i}` : "") + part, ""), values));
    await q(`TRUNCATE kerkesat RESTART IDENTITY CASCADE;
      INSERT INTO profilet(github_id,emri,roli) VALUES ('${OWNER}','Shoferi Pronar','shofer'),('${OTHER_DRIVER}','Shoferi Tjetër','shofer'),
        ('${P1}','Udhëtarja A','udhetar'),('${P2}','Udhëtari B','udhetar') ON CONFLICT(github_id) DO UPDATE SET roli=EXCLUDED.roli;
      INSERT INTO udhetimet(id,nisja,destinacioni,ora,vendtakimi,vende,shofer_id) VALUES
        ('w12-dy','Qyteti A','AAB','08:00','Stacioni A',2,'${OWNER}'),
        ('w12-nje','Qyteti B','AAB','09:00','Stacioni B',1,'${OWNER}'),
        ('w12-tjeter','Qyteti C','AAB','10:00','Stacioni C',3,'${OTHER_DRIVER}')
      ON CONFLICT(id) DO UPDATE SET vende=EXCLUDED.vende, shofer_id=EXCLUDED.shofer_id, aktiv=true;`);
  });
  afterAll(async () => {
    if (process.env.RIDESHARE_EVIDENCE === "1") {
      mkdirSync("../docs/prova", { recursive: true });
      writeFileSync("../docs/prova/java-12-rezultatet.json", JSON.stringify(evidence, null, 2) + "\n");
    }
    await q("TRUNCATE kerkesat RESTART IDENTITY CASCADE; DELETE FROM udhetimet WHERE id LIKE 'w12-%'");
    await pool?.end();
  });

  test("1 · valid acceptance: 2 → 1 seat, both sides read the stored state, repetition is idempotent", async () => {
    const k = await newRequest(P1, "w12-dy");
    const before = await seats("w12-dy");
    as(OWNER); const first = await veproKerkesen("accept", k);
    const after = await seats("w12-dy");
    const repeat = await veproKerkesen("accept", k);
    const afterRepeat = await seats("w12-dy");
    expect([before, first, after, repeat, afterRepeat]).toEqual([2, "pranuar", 1, "perfunduar", 1]);
    expect(await statusOf(k)).toBe("accepted");
    expect(await notices(k)).toBe(1);
    as(OWNER); const driverView = (await lexoKerkesat()).find(r => r.id === k);
    as(P1); const passengerView = (await lexoKerkesat()).find(r => r.id === k);
    expect(driverView).toMatchObject({ statusi: "accepted", vende_lira: 1 });
    expect(passengerView).toMatchObject({ statusi: "accepted", vende_lira: 1 });
    evidence.rasti1 = { udhetimi: "w12-dy", kerkesa: k, vendePara: before, pergjigjja: first, vendePas: after,
      perseritja: repeat, vendePasPerseritjes: afterRepeat, statusi: "accepted", njoftime: 1,
      shoferiSheh: { statusi: driverView?.statusi, vende_lira: driverView?.vende_lira },
      udhetariSheh: { statusi: passengerView?.statusi, vende_lira: passengerView?.vende_lira } };
  });

  test("1b · the real Server Action ignores client-supplied role, owner and seat fields", async () => {
    const k = await newRequest(P1, "w12-dy");
    const form = new FormData();
    form.set("id", k); form.set("roli", "shofer"); form.set("shofer_id", P1); form.set("vende", "0"); form.set("vende_lira", "99");
    as(P1);
    await expect(pranoKerkesen(form)).rejects.toMatchObject({ url: "/shofer?m=ndaluar" });
    expect([await statusOf(k), await seats("w12-dy")]).toEqual(["pending", 2]);
    as(OWNER);
    await expect(pranoKerkesen(form)).rejects.toMatchObject({ url: "/shofer?m=pranuar" });
    expect([await statusOf(k), await seats("w12-dy")]).toEqual(["accepted", 1]);
    evidence.rasti1b = { veprimi: "pranoKerkesen(FormData)", fushaTeManipuluara: ["roli=shofer", `shofer_id=${P1}`, "vende=0", "vende_lira=99"],
      siUdhetar: "/shofer?m=ndaluar", siPronar: "/shofer?m=pranuar", vendePas: 1 };
  });

  test("2 · unauthenticated, passenger, unrelated driver, invalid and nonexistent IDs change nothing", async () => {
    const k = await newRequest(P1, "w12-dy");
    const before = await snapshot();
    const attempts: [string, string | null, unknown, string][] = [
      ["pa sesion", null, k, "hyr"],
      ["sesion i udhëtarit", P1, k, "ndaluar"],
      ["udhëtar tjetër", P2, k, "ndaluar"],
      ["shofer që nuk e zotëron udhëtimin", OTHER_DRIVER, k, "ndaluar"],
      ["ID tekst", OWNER, "abc", "fushe"],
      ["ID zero", OWNER, "0", "fushe"],
      ["ID negative", OWNER, "-1", "fushe"],
      ["injektim SQL", OWNER, `${k} OR 1=1`, "fushe"],
      ["ID bosh", OWNER, "", "fushe"],
      ["ID jashtë bigint", OWNER, "9223372036854775808", "fushe"],
      ["ID jo-tekst", OWNER, 42, "fushe"],
      ["ID që nuk ekziston", OWNER, "999999", "ndaluar"],
    ];
    const results: Record<string, string> = {};
    for (const [label, user, id, expected] of attempts) {
      as(user);
      const result = await veproKerkesen("accept", id);
      results[label] = result;
      expect(result, label).toBe(expected);
      expect(await snapshot(), label).toEqual(before);
    }
    // Rejection is also enforced inside SQL even if the application check were bypassed.
    const direct = await q("SELECT rideshare_request_action($1,'accept',NULL,$2,NULL) AS r", [OTHER_DRIVER, k]);
    expect(direct[0].r).toBe("ndaluar");
    expect(await snapshot()).toEqual(before);
    evidence.rasti2 = { kerkesa: k, vendeGjate: 2, statusiGjate: "pending", pergjigjet: results, sqlDrejtperdrejt: direct[0].r, databazaENdryshuar: false };
  });

  test("3 · two different requests race for the last seat: exactly one wins (both orders)", async () => {
    const rounds: Record<string, unknown>[] = [];
    for (const order of ["K1 → K2", "K2 → K1"]) {
      await q(`TRUNCATE kerkesat RESTART IDENTITY CASCADE; UPDATE udhetimet SET vende=1 WHERE id='w12-nje'`);
      const k1 = await newRequest(P1, "w12-nje"), k2 = await newRequest(P2, "w12-nje");
      const ids = order === "K1 → K2" ? [k1, k2] : [k2, k1];
      as(OWNER);
      const { results, waiting } = await overlapping("w12-nje", ids.map(id => () => veproKerkesen("accept", id)));
      const states = await q("SELECT id::text, statusi FROM kerkesat WHERE udhetimi_id='w12-nje' ORDER BY id");
      expect([...results].sort()).toEqual(["pa_vende", "pranuar"]);
      expect(states.filter(s => s.statusi === "accepted")).toHaveLength(1);
      expect(states.filter(s => s.statusi === "pending")).toHaveLength(1);
      expect(await seats("w12-nje")).toBe(0);
      expect(Number((await q("SELECT count(*) FROM njoftimet"))[0].count)).toBe(1);
      const winner = String(states.find(s => s.statusi === "accepted")!.id);
      expect(await notices(winner)).toBe(1);
      as(P1); const viewA = (await lexoKerkesat())[0];
      as(P2); const viewB = (await lexoKerkesat())[0];
      expect([viewA.vende_lira, viewB.vende_lira]).toEqual([0, 0]);
      expect([viewA.statusi, viewB.statusi].sort()).toEqual(["accepted", "pending"]);
      rounds.push({ rendi: order, thirrjet: ids, thirrjeNePritjeNjekohesisht: waiting, pergjigjet: Object.fromEntries(ids.map((id, i) => [id, results[i]])),
        gjendja: Object.fromEntries(states.map(s => [String(s.id), s.statusi])), vendePas: 0, njoftime: 1,
        udhetarjaA: { statusi: viewA.statusi, vende_lira: viewA.vende_lira }, udhetariB: { statusi: viewB.statusi, vende_lira: viewB.vende_lira } });
    }
    evidence.rasti3 = rounds;
  });

  test("3b · the same request accepted twice concurrently deducts once and notifies once", async () => {
    const k = await newRequest(P1, "w12-dy");
    as(OWNER);
    const { results, waiting } = await overlapping("w12-dy", [() => veproKerkesen("accept", k), () => veproKerkesen("accept", k)]);
    expect([...results].sort()).toEqual(["perfunduar", "pranuar"]);
    expect([await seats("w12-dy"), await statusOf(k), await notices(k)]).toEqual([1, "accepted", 1]);
    evidence.rasti3b = { kerkesa: k, thirrjeNePritjeNjekohesisht: waiting, pergjigjet: results, vendePas: 1, njoftime: 1 };
  });

  test("3c · acceptance competing with the passenger's cancellation ends in one consistent state", async () => {
    const outcomes: Record<string, unknown>[] = [];
    for (const first of ["accept", "cancel"] as const) {
      await q(`TRUNCATE kerkesat RESTART IDENTITY CASCADE; UPDATE udhetimet SET vende=1 WHERE id='w12-nje'`);
      const k = await newRequest(P1, "w12-nje");
      mocks.session.mockReset();
      const calls = first === "accept"
        ? [() => { asOnce(OWNER); return veproKerkesen("accept", k); }, () => { asOnce(P1); return veproKerkesen("cancel", k); }]
        : [() => { asOnce(P1); return veproKerkesen("cancel", k); }, () => { asOnce(OWNER); return veproKerkesen("accept", k); }];
      const { results, waiting } = await overlapping("w12-nje", calls);
      const final = await statusOf(k);
      expect(results).toContain("perfunduar");
      expect(["accepted", "cancelled"]).toContain(final);
      expect(await seats("w12-nje")).toBe(final === "accepted" ? 0 : 1);
      expect(await notices(k)).toBe(final === "accepted" ? 1 : 0);
      outcomes.push({ eNisurPar: first, thirrjeNePritjeNjekohesisht: waiting, pergjigjet: results, statusiFinal: final, vendePas: await seats("w12-nje"), njoftime: await notices(k) });
    }
    evidence.rasti3c = outcomes;
  });

  test("multi-seat requests are preserved and capacity can never become negative", async () => {
    const k = await newRequest(P1, "w12-dy", "2");
    const extra = await newRequest(P2, "w12-dy", "1");
    as(OWNER);
    expect(await veproKerkesen("accept", k)).toBe("pranuar");
    expect(await seats("w12-dy")).toBe(0);
    expect(await veproKerkesen("accept", extra)).toBe("pa_vende");
    expect(await statusOf(extra)).toBe("pending");
    await expect(q("UPDATE udhetimet SET vende=-1 WHERE id='w12-dy'")).rejects.toThrow(/check constraint/);
    const constraint = await q(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE conrelid='public.udhetimet'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%vende%'`);
    expect(constraint.map(c => c.def)).toContain("CHECK ((vende >= 0))");
    evidence.kufizimi = { kerkesa2Vende: k, pergjigjja: "pranuar", vendePas: 0, kerkesaTjeter: extra, pergjigjjaTjeter: "pa_vende",
      kufizimi: constraint.map(c => c.def), updateNegativ: "refuzohet nga CHECK" };
  });

  test("a failure inside the transaction rolls back status, seats and notification together", async () => {
    const k = await newRequest(P1, "w12-dy");
    await q(`CREATE OR REPLACE FUNCTION w12_fail() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'w12 test failure'; END $$;
      CREATE TRIGGER w12_fail BEFORE INSERT ON njoftimet FOR EACH ROW EXECUTE FUNCTION w12_fail();`);
    try {
      as(OWNER);
      expect(await veproKerkesen("accept", k)).toBe("databaza");
      expect([await statusOf(k), await seats("w12-dy"), await notices(k)]).toEqual(["pending", 2, 0]);
    } finally { await q("DROP TRIGGER w12_fail ON njoftimet; DROP FUNCTION w12_fail()"); }
    as(OWNER); expect(await veproKerkesen("accept", k)).toBe("pranuar");
    evidence.rollback = { kerkesa: k, pergjigjjaGjateDeshtimit: "databaza", gjendjaPas: ["pending", 2, 0], pasRiprovimit: "pranuar" };
  });
});
