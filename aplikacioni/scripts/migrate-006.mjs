// Guarded runner for migration 006. Usage: node scripts/migrate-006.mjs check|up|down [--confirm=<database host>]
// Reads MIGRATION_DATABASE_URL (use the direct, non-pooled address). Never prints the URL or any row.
// `up`/`down` run in ONE transaction and commit only if the function changed as expected and no row did.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";

const mode = process.argv[2];
const url = process.env.MIGRATION_DATABASE_URL;
if (!["check", "up", "down"].includes(mode) || !url) throw new Error("Usage: MIGRATION_DATABASE_URL=... node scripts/migrate-006.mjs check|up|down");
const host = new URL(url).hostname;
if (host.includes("-pooler")) throw new Error("Use the direct (non-pooled) database address");
if (mode !== "check" && process.argv[3] !== `--confirm=${host}`) throw new Error(`Writing requires --confirm=${host}`);

const file = path => readFileSync(new URL(`../migrations/${path}`, import.meta.url), "utf8").replace(/\r/g, "");
const body = sql => sql.match(/FUNCTION public\.rideshare_request_action\([\s\S]*?AS \$\$([\s\S]*?)\$\$;/)[1];
const upSql = file("006-request-acceptance.sql"), downSql = file("rollback/006-request-acceptance.down.sql");
const state = source => source === body(upSql) ? "006" : source === body(downSql) ? "003" : "unknown";
const signature = "public.rideshare_request_action(text,text,text,bigint,integer)";
const TABLES = ["kerkesat", "local_accounts", "njoftimet", "preferimet", "profilet", "udhetimet"];

const client = new pg.Client({ connectionString: url.replace("sslmode=require", "sslmode=verify-full"), connectionTimeoutMillis: 20_000 });
async function inspect() {
  const { rows: [f] } = await client.query(`SELECT prosrc, proowner::regrole::text AS owner, proacl::text AS acl, prosecdef, proconfig::text AS config,
    (SELECT count(*)::int FROM pg_proc WHERE proname='rideshare_request_action') AS overloads FROM pg_proc WHERE oid=$1::regprocedure`, [signature]);
  const { prosrc, ...properties } = f;
  const rows = {};
  for (const table of TABLES) {
    const { rows: [r] } = await client.query(`SELECT count(*)::int AS n, coalesce(string_agg(md5(t::text), '' ORDER BY md5(t::text)), '') AS h FROM public.${table} t`);
    rows[table] = `${r.n} rows ${createHash("sha256").update(r.h).digest("hex").slice(0, 12)}`;
  }
  return { version: state(prosrc), properties: JSON.stringify(properties), rows };
}
await client.connect();
try {
  // REPEATABLE READ: writes by app users during the run cannot look like changes made by the migration.
  await client.query(`BEGIN ISOLATION LEVEL REPEATABLE READ${mode === "check" ? " READ ONLY" : ""}`);
  const before = await inspect();
  console.log("host", host, "| function version", before.version, before.properties); console.table(before.rows);
  if (mode !== "check") {
    const [from, to, sql] = mode === "up" ? ["003", "006", upSql] : ["006", "003", downSql];
    if (before.version !== from) throw new Error(`Expected version ${from}, found ${before.version}; nothing was changed`);
    await client.query(sql.replace(/^(BEGIN|COMMIT);$/gm, ""));
    const after = await inspect();
    if (after.version !== to || after.properties !== before.properties || JSON.stringify(after.rows) !== JSON.stringify(before.rows))
      throw new Error("Verification failed; rolling back");
    await client.query("COMMIT");
    console.log(`Committed ${from} -> ${to}. Owner, privileges and all rows are unchanged.`);
  }
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("ROLLED BACK:", error.message); process.exitCode = 1;
} finally { await client.query("ROLLBACK").catch(() => {}); await client.end(); }
