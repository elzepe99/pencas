// Valida migraciones + seed + reglas RLS contra Postgres en WASM (PGlite): sin Docker ni Postgres instalado.
// Anda en Windows, macOS y Linux. Uso: npm run db:check
// (Con Postgres instalado en Linux también sirve: npm run db:check:pg)
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rel = (...p) => path.join(root, ...p);
// Saca las meta-órdenes de psql (\set, \pset, \echo): PGlite solo entiende SQL.
const sql = (file) => readFileSync(file, "utf8").split(/\r?\n/).filter((l) => !l.trimStart().startsWith("\\")).join("\n");

const db = await PGlite.create({ extensions: { pgcrypto } });
let passed = 0;
const onNotice = (n) => {
  if (n.message?.startsWith("ok · ")) passed++;
  console.log("  " + n.message);
};

const steps = [
  ["supabase-stub.sql", rel("scripts/sql/supabase-stub.sql")],
  ...readdirSync(rel("supabase/migrations")).filter((f) => f.endsWith(".sql")).sort().map((f) => [f, rel("supabase/migrations", f)]),
  ["seed.sql", rel("supabase/seed.sql")],
];

try {
  for (const [name, file] of steps) {
    console.log("→ " + name);
    await db.exec(sql(file));
  }
  console.log("→ pruebas RLS");
  await db.exec(sql(rel("scripts/sql/rls-tests.sql")), { onNotice });
  console.log(`✔ Todas las pruebas SQL pasaron (${passed})`);
} catch (e) {
  console.error(`\n✘ ${e.message}`);
  if (e.where) console.error(`  en: ${e.where}`);
  if (e.position && e.query === undefined) console.error(`  posición: ${e.position}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
