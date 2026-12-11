// Copias de seguridad de la base de la penca, sin Docker ni Postgres instalado. Ver docs/BACKUP.md.
//
// Cómo funciona:
// - Lee la base con la CLI de Supabase en modo solo lectura (`supabase db query --remote --read-only`),
//   con la sesión de `npx supabase login`: no usa la contraseña de la base ni la service_role key.
//   (`supabase db dump` no sirve acá: corre pg_dump adentro de Docker.)
// - Todos los datos salen en UNA consulta, así son de un mismo instante.
// - Cada fila viaja como el texto JSON que arma Postgres (to_json): no pasa por números de JavaScript,
//   así que no se pierde precisión.
// - La copia va a una carpeta con fecha FUERA del repo: el repo es público y la copia tiene emails y
//   contraseñas cifradas.
// - Junto a los datos van los archivos SQL para restaurarla, y se prueba restaurarla en una base de
//   juguete (PGlite) comparando fila por fila.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DEFAULT_DIR = path.join(os.homedir(), "Documents", "penca-copias");
export const FORMAT = 1;

const CLI = path.join(ROOT, "node_modules", "supabase", "dist", "supabase.js");
// El API de Supabase rechaza pedidos grandes (probado: 3 MB pasa, 8 MB da 413). Cada archivo de
// restauración queda por debajo de 1 MB, y cada pedazo de tabla por debajo de eso.
const PART_BYTES = 1_000_000;
const CHUNK_BYTES = 900_000;
const PART_RE = /^restaurar-(\d+)-de-(\d+)\.sql$/;

export class FriendlyError extends Error {}

export const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;
const bytes = (s) => Buffer.byteLength(s, "utf8");
const readText = (file) => readFileSync(file, "utf8");
// Saca las meta-órdenes de psql (\set, \echo): PGlite solo entiende SQL (igual que scripts/check-sql.mjs).
const stripPsql = (sql) => sql.split(/\r?\n/).filter((l) => !l.trimStart().startsWith("\\")).join("\n");

// ─── Proyecto enlazado y CLI de Supabase ───

export function linkedProject() {
  const dir = path.join(ROOT, "supabase", ".temp");
  const refFile = path.join(dir, "project-ref");
  const ref = existsSync(refFile) ? readText(refFile).trim() : "";
  if (!ref) return null;
  let name = ref;
  try {
    name = JSON.parse(readText(path.join(dir, "linked-project.json"))).name || ref;
  } catch {}
  return { ref, name };
}

function runCli(args) {
  const r = spawnSync(process.execPath, [CLI, ...args, "--output-format", "json", "--agent", "no"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 1 << 30,
    windowsHide: true,
    timeout: 10 * 60_000,
  });
  if (r.error) throw new FriendlyError(`No pude correr la herramienta de Supabase (${r.error.message}). ¿Corriste npm install?`);
  let out = null;
  try {
    out = JSON.parse(r.stdout);
  } catch {}
  if (r.status === 0 && out?._tag !== "Error") return Array.isArray(out) ? out : (out?.rows ?? []);
  throw new FriendlyError(explainCliError(out, r));
}

function explainCliError(out, r) {
  let msg = out?.error?.message;
  if (!msg) {
    msg = `${r.stdout ?? ""}\n${r.stderr ?? ""}`
      .split(/\r?\n/)
      .filter((l) => l.trim() && !/new version of supabase cli|recommend updating|^Target:/i.test(l))
      .join("\n");
  }
  const inner = /unexpected status \d+: (\{.*\})\s*$/s.exec(msg ?? "");
  if (inner) {
    try {
      msg = JSON.parse(inner[1]).message ?? msg;
    } catch {}
  }
  msg = String(msg || `sin detalle, código ${r.status}`)
    .replace(/^Failed to run sql query:\s*/i, "")
    .replace(/^ERROR:\s+[0-9A-Z]{5}:\s*/, "")
    .trim();
  if (/access.?token|supabase login|not logged in|unauthori[sz]ed|status 401/i.test(msg)) {
    return `Supabase no te reconoce en esta compu. Entrá con:\n\n    npx supabase login\n\ny volvé a probar. (Detalle: ${msg})`;
  }
  if (/project ref|supabase link/i.test(msg)) {
    return `Esta carpeta no está enlazada a un proyecto de Supabase. Enlazala con:\n\n    npx supabase link --project-ref <ref>\n\n(Detalle: ${msg})`;
  }
  return msg;
}

// La base del proyecto enlazado, a través de la CLI. read() es siempre de solo lectura.
export function supabaseRemote() {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "penca-copia-"));
  let n = 0;
  return {
    async read(sql) {
      const file = path.join(tmp, `consulta-${++n}.sql`);
      writeFileSync(file, sql);
      try {
        return runCli(["db", "query", "--remote", "--read-only", "-f", file]);
      } finally {
        rmSync(file, { force: true });
      }
    },
    async runFile(file) {
      return runCli(["db", "query", "--remote", "--yes", "-f", file]);
    },
    async close() {
      rmSync(tmp, { recursive: true, force: true });
    },
  };
}

// ─── Bases de juguete (PGlite, en memoria) ───

export async function newPglite() {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto");
  return PGlite.create({ extensions: { pgcrypto } });
}

export function pgliteRemote(db) {
  return {
    async read(sql) {
      await db.exec("begin transaction read only");
      try {
        return (await db.query(sql)).rows;
      } finally {
        await db.exec("rollback");
      }
    },
    async runFile(file) {
      await db.exec(readText(file));
      return [];
    },
    async close() {},
  };
}

export function repoMigrations() {
  const dir = path.join(ROOT, "supabase", "migrations");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => path.join(dir, f));
}

// Base de ejemplo para `--prueba`: las migraciones del repo + supabase/seed.sql. No se conecta a nada.
// Con `authDdl` (el formato de copia.json), auth.users y auth.identities tienen esas columnas en vez
// de las del stub.
export async function exampleDatabase({ authDdl } = {}) {
  const db = await newPglite();
  await db.exec(stripPsql(readText(path.join(ROOT, "scripts", "sql", "supabase-stub.sql"))));
  if (authDdl) await buildAuthTables(db, authDdl);
  const files = repoMigrations();
  for (const f of files) await db.exec(readText(f));
  await db.exec(stripPsql(readText(path.join(ROOT, "supabase", "seed.sql"))));
  // El historial de migraciones, como lo guarda Supabase.
  await db.exec(`create schema supabase_migrations;
    create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text);`);
  for (const f of files) {
    const [, version, name] = /^(\d+)_(.*)\.sql$/.exec(path.basename(f)) ?? [];
    await db.query("insert into supabase_migrations.schema_migrations values ($1, array[$2::text], $3)", [version, readText(f), name]);
  }
  return db;
}

// ─── Leer la base ───

const META_SQL = `
select json_build_object(
  'tables', (
    select coalesce(json_agg(json_build_object(
             'name', format('%I.%I', n.nspname, c.relname),
             'columns', (select json_agg(a.attname order by a.attnum) from pg_attribute a
                          where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped),
             'pk', (select json_agg(a.attname order by k.ord)
                      from pg_index i
                      cross join unnest(i.indkey::int2[]) with ordinality k(attnum, ord)
                      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
                     where i.indrelid = c.oid and i.indisprimary)
           ) order by n.nspname <> 'auth', n.nspname, c.relname <> 'users', c.relname), '[]'::json)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind in ('r', 'p') and not c.relispartition
       and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname in ('users', 'identities')))
  ),
  'has_migrations', to_regclass('supabase_migrations.schema_migrations') is not null,
  'has_cron', to_regclass('cron.job') is not null,
  'has_vault', to_regclass('vault.secrets') is not null
)::text as meta`;

// Cómo son las tablas de auth (columnas, claves, índices únicos): sirve para armar la base de prueba
// con las mismas columnas que la de verdad.
function authDdlSql(meta) {
  const auth = meta.tables.filter((t) => t.name.startsWith("auth."));
  if (!auth.length) return "'{}'::json";
  const one = (t) => `${lit(t.name)}, json_build_object(
    'columns', (select json_agg(json_build_object('name', a.attname, 'type', format_type(a.atttypid, a.atttypmod),
                  'not_null', a.attnotnull, 'generated', a.attgenerated <> '', 'default', pg_get_expr(d.adbin, d.adrelid)) order by a.attnum)
                  from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
                 where a.attrelid = ${lit(t.name)}::regclass and a.attnum > 0 and not a.attisdropped),
    'constraints', (select coalesce(json_agg(pg_get_constraintdef(c.oid) order by c.contype <> 'p', c.contype, c.conname), '[]'::json)
                      from pg_constraint c where c.conrelid = ${lit(t.name)}::regclass and c.contype in ('p', 'u', 'c', 'f')),
    'unique_indexes', (select coalesce(json_agg(pg_get_indexdef(x.indexrelid) order by x.indexrelid), '[]'::json)
                         from pg_index x where x.indrelid = ${lit(t.name)}::regclass and x.indisunique
                          and not exists (select 1 from pg_constraint c where c.conindid = x.indexrelid)))`;
  return `json_build_object(${auth.map(one).join(",\n  ")})`;
}

function dataSql(meta) {
  const tables = meta.tables.map((t) => {
    const order = t.pk?.length ? t.pk.map((c) => `penca_row.${ident(c)}`).join(", ") : "to_json(penca_row)::text";
    return `select ${lit(t.name)} as k, (select count(*) from ${t.name}) as n,
           (select coalesce(json_agg(to_json(penca_row)::text order by ${order}), '[]'::json) from ${t.name} penca_row) as v`;
  });
  const migrations = meta.has_migrations
    ? `(select coalesce(json_agg(json_build_object('version', version, 'name', name, 'statements', statements) order by version), '[]'::json)
         from supabase_migrations.schema_migrations)`
    : "'[]'::json";
  const cron = meta.has_cron
    ? `(select coalesce(json_agg(json_build_object('jobname', jobname, 'schedule', schedule, 'command', command, 'active', active) order by jobid), '[]'::json)
         from cron.job)`
    : "'[]'::json";
  const vault = meta.has_vault ? `(select coalesce(json_agg(name order by name), '[]'::json) from vault.secrets)` : "'[]'::json";
  return `
select json_build_object(
  'taken_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'server_version', current_setting('server_version'),
  'timezone', current_setting('TimeZone'),
  'migrations', ${migrations},
  'cron_jobs', ${cron},
  'vault_secret_names', ${vault},
  'auth_ddl', ${authDdlSql(meta)},
  'tables', (select json_object_agg(k, json_build_object('count', n, 'rows', v)) from (
    ${tables.join("\n    union all\n    ")}
  ) x)
)::text as data`;
}

// Lee toda la base (solo lectura) y devuelve la copia, sin guardarla.
export async function exportDatabase(remote) {
  const [m] = await remote.read(META_SQL);
  const meta = JSON.parse(m.meta);
  if (!meta.tables.some((t) => t.name.startsWith("public."))) {
    throw new FriendlyError("No encontré las tablas de la penca en esa base. ¿Es el proyecto correcto?");
  }
  const [d] = await remote.read(dataSql(meta));
  const data = JSON.parse(d.data);
  const rows = {};
  const tables = meta.tables.map((t) => {
    const got = data.tables[t.name];
    if (!got || got.rows.length !== Number(got.count)) throw new Error(`La tabla ${t.name} no salió completa.`);
    rows[t.name] = got.rows;
    return { name: t.name, columns: t.columns, pk: t.pk ?? [], count: got.rows.length };
  });
  return {
    taken_at: data.taken_at,
    server_version: data.server_version,
    timezone: data.timezone,
    tables,
    migrations: data.migrations,
    cron_jobs: data.cron_jobs,
    vault_secret_names: data.vault_secret_names,
    auth_ddl: data.auth_ddl,
    rows,
  };
}

// ─── Guardar ───

// Lee la base, guarda la copia en una carpeta nueva dentro de `root` y la prueba en una base de juguete.
// Si la prueba falla, la copia queda guardada igual y `problem` dice qué pasó.
export async function makeBackup({ remote, project, root, suffix = "", log = console.log }) {
  assertOutsideRepo(root);
  log("→ Leyendo la base (solo lectura)…");
  const data = await exportDatabase(remote);
  const dir = newBackupDir(root, suffix);
  const backup = { format: FORMAT, id: path.basename(dir), project, ...data };
  log(`→ Guardando en ${dir}`);
  const files = writeBackup(dir, backup);
  log("→ Probando restaurarla en una base de prueba (la de verdad no se toca)…");
  let problem = null;
  try {
    await verifyBackup(backup, files);
  } catch (e) {
    problem = e.message;
  }
  writeReadme(dir, backup, files, problem);
  return { dir, backup, files, problem };
}

export function assertOutsideRepo(dir) {
  const rel = path.relative(ROOT, path.resolve(dir));
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
    throw new FriendlyError(`La copia no puede ir dentro del proyecto (${ROOT}): el repo es público y la copia tiene datos personales.`);
  }
}

export function newBackupDir(root, suffix = "") {
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, "0");
  const base = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}-${p2(d.getMinutes())}${suffix}`;
  let dir = path.join(root, base);
  for (let i = 2; existsSync(dir); i++) dir = path.join(root, `${base}-${i}`);
  return dir;
}

// Escribe copia.json y los archivos para restaurar. Devuelve las rutas de esos archivos, en orden.
export function writeBackup(dir, backup) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "copia.json"), JSON.stringify(backup));
  const parts = buildRestoreParts(backup);
  return parts.map((sql, i) => {
    const file = path.join(dir, `restaurar-${i + 1}-de-${parts.length}.sql`);
    writeFileSync(file, sql);
    return file;
  });
}

export function loadBackup(dir) {
  const file = path.join(dir, "copia.json");
  if (!existsSync(file)) throw new FriendlyError(`En ${dir} no hay una copia (falta copia.json).`);
  const backup = JSON.parse(readText(file));
  if (backup.format !== FORMAT) throw new FriendlyError(`No conozco el formato de esta copia (${backup.format}).`);
  const parts = readdirSync(dir)
    .map((f) => ({ f, m: PART_RE.exec(f) }))
    .filter((x) => x.m)
    .sort((a, b) => Number(a.m[1]) - Number(b.m[1]));
  const total = parts.length ? Number(parts[0].m[2]) : 0;
  if (!total || parts.length !== total || parts.some((x, i) => Number(x.m[1]) !== i + 1 || Number(x.m[2]) !== total)) {
    throw new FriendlyError(`A la copia de ${dir} le faltan archivos restaurar-*.sql.`);
  }
  return { backup, files: parts.map((x) => path.join(dir, x.f)) };
}

export function listBackups(root = DEFAULT_DIR) {
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .filter((f) => existsSync(path.join(root, f, "copia.json")))
    .sort()
    .reverse()
    .map((f) => path.join(root, f));
}

// ─── Archivos para restaurar ───
//
// Partes 1..N-1: cargan los datos en una tabla de paso (penca_restore.chunks). No tocan la penca.
// Parte N: un solo bloque que, si todo cierra, reemplaza todo lo de la penca por lo de la copia y
// borra la tabla de paso; si algo falla, no cambia nada. Cada parte es menor a ~1 MB porque el API
// de Supabase no acepta pedidos grandes.

function randomTag(prefix, avoid) {
  for (;;) {
    const tag = `$${prefix}_${randomBytes(4).toString("hex")}$`;
    if (!avoid.some((s) => s.includes(tag))) return tag;
  }
}

export function buildRestoreParts(backup) {
  const allRows = Object.values(backup.rows).flat();
  const jtag = randomTag("datos", allRows);
  const statements = [];
  const chunks = {};
  for (const t of backup.tables) {
    chunks[t.name] = 0;
    let cur = [];
    let size = 0;
    const flush = () => {
      chunks[t.name]++;
      statements.push(
        `insert into penca_restore.chunks (backup_id, tbl, part, rows)\nvalues (${lit(backup.id)}, ${lit(t.name)}, ${chunks[t.name]}, ${jtag}[\n${cur.join(",\n")}\n]${jtag}::jsonb)\non conflict (backup_id, tbl, part) do update set rows = excluded.rows;`,
      );
      cur = [];
      size = 0;
    };
    for (const row of backup.rows[t.name]) {
      if (cur.length && size + bytes(row) > CHUNK_BYTES) flush();
      cur.push(row);
      size += bytes(row) + 2;
    }
    if (cur.length) flush();
  }

  const groups = [[]];
  let size = 0;
  for (const s of statements) {
    if (groups.at(-1).length && size + bytes(s) > PART_BYTES) {
      groups.push([]);
      size = 0;
    }
    groups.at(-1).push(s);
    size += bytes(s);
  }
  const total = groups.length + 1;
  const parts = groups.map(
    (g, i) => `-- Penca · restauración de la copia ${backup.id} · parte ${i + 1} de ${total}
-- Carga los datos en una tabla de paso (penca_restore). Todavía no cambia nada de la penca:
-- eso lo hace la última parte. Correlas todas, en orden. Ver docs/BACKUP.md.
create schema if not exists penca_restore;
create table if not exists penca_restore.chunks (
  backup_id text not null,
  tbl text not null,
  part int not null,
  rows jsonb not null,
  primary key (backup_id, tbl, part)
);
${g.join("\n\n")}
`,
  );

  const cfg = {
    backup_id: backup.id,
    tables: backup.tables.map((t) => t.name),
    public_tables: backup.tables.filter((t) => t.name.startsWith("public.")).map((t) => t.name),
    columns: Object.fromEntries(backup.tables.map((t) => [t.name, t.columns])),
    counts: Object.fromEntries(backup.tables.map((t) => [t.name, t.count])),
    chunks,
  };
  parts.push(finalPart(backup.id, cfg, total));
  return parts;
}

function finalPart(id, cfg, total) {
  const cfgText = JSON.stringify(cfg);
  const body = randomTag("penca", [cfgText]);
  const ctag = randomTag("cfg", [cfgText]);
  return `-- Penca · restauración de la copia ${id} · parte ${total} de ${total} (la única que cambia la base)
-- Reemplaza todo lo de la penca por lo de la copia, en un solo paso: si algo falla, no cambia nada.
-- Las cuentas que no están en la copia se borran; las que están quedan como hoy (con su contraseña de hoy).
-- Antes tiene que haber corrido ${total === 2 ? "la parte 1" : `cada parte, de la 1 a la ${total - 1}`}. Ver docs/BACKUP.md.
do ${body}
declare
  cfg constant jsonb := ${ctag}${cfgText}${ctag};
  bid constant text := cfg ->> 'backup_id';
  t text;
  rel regclass;
  cols text;
  n bigint;
  r record;
begin
  -- 1. ¿Están todas las partes y todas las tablas?
  if to_regclass('penca_restore.chunks') is null then
    raise exception 'Faltan las partes anteriores de la copia: corré todas, en orden, y esta al final.';
  end if;
  for r in select key as tbl, value::int as expected from jsonb_each_text(cfg -> 'chunks') loop
    select count(*) into n from penca_restore.chunks c where c.backup_id = bid and c.tbl = r.tbl;
    if n <> r.expected then
      raise exception 'Faltan partes de la copia (% tiene % de %): corré todas, en orden, y esta al final.', r.tbl, n, r.expected;
    end if;
  end loop;
  for t in select jsonb_array_elements_text(cfg -> 'tables') loop
    if to_regclass(t) is null then
      raise exception 'En esta base falta la tabla %. Primero aplicá el esquema: npx supabase db push', t;
    end if;
  end loop;

  -- 2. Vaciar las tablas de la penca.
  select string_agg(x::regclass::text, ', ') into cols from jsonb_array_elements_text(cfg -> 'public_tables') x;
  if cols is not null then
    execute 'truncate table ' || cols || ' cascade';
  end if;

  -- 3. Borrar las cuentas creadas después de la copia (se van con sus sesiones e identidades).
  if cfg -> 'tables' ? 'auth.users' then
    delete from auth.users u
     where not exists (select 1 from penca_restore.chunks c cross join lateral jsonb_array_elements(c.rows) e
                        where c.backup_id = bid and c.tbl = 'auth.users' and e ->> 'id' = u.id::text);
  end if;

  -- 4. Cargar los datos. Sin triggers ni chequeos fila por fila (en la copia los datos ya eran
  --    coherentes); las relaciones entre tablas se chequean todas juntas en el paso 5.
  --    Cuentas e identidades: solo se agregan las que faltan.
  set local session_replication_role = replica;
  for t in select jsonb_array_elements_text(cfg -> 'tables') loop
    rel := t::regclass;
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into cols
      from pg_attribute a
     where a.attrelid = rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
       and (cfg -> 'columns' -> t) ? a.attname;
    if cols is null then
      raise exception 'La tabla % no tiene columnas en común con la copia.', t;
    end if;
    for r in select c.rows from penca_restore.chunks c where c.backup_id = bid and c.tbl = t order by c.part loop
      execute format('insert into %s (%s) overriding system value select %s from jsonb_populate_recordset(null::%s, $1)%s',
                     rel, cols, cols, rel, case when t like 'auth.%' then ' on conflict do nothing' else '' end)
        using r.rows;
    end loop;
  end loop;
  set local session_replication_role = origin;

  -- 5. Chequeos. Si algo no cierra, se deshace todo.
  for t in select jsonb_array_elements_text(cfg -> 'public_tables') loop
    execute format('select count(*) from %s', t::regclass) into n;
    if n <> (cfg -> 'counts' ->> t)::bigint then
      raise exception 'La tabla % quedó con % filas y en la copia tiene %.', t, n, cfg -> 'counts' ->> t;
    end if;
  end loop;
  for t in select x from jsonb_array_elements_text(cfg -> 'tables') x where x like 'auth.%' loop
    execute format('select count(*) from penca_restore.chunks c cross join lateral jsonb_array_elements(c.rows) e
                     where c.backup_id = $1 and c.tbl = $2 and not exists (select 1 from %s x where x.id::text = e ->> ''id'')', t::regclass)
      into n using bid, t;
    if n > 0 then
      raise exception 'No se pudieron recrear % filas de % de la copia (¿un email repetido?).', n, t;
    end if;
  end loop;
  for r in
    select con.conname, con.conrelid::regclass as child, con.confrelid::regclass as parent,
           (select string_agg(format('c.%I is not null', a.attname), ' and ')
              from unnest(con.conkey) k(attnum)
              join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum) as filled,
           (select string_agg(format('p.%I = c.%I', pa.attname, ca.attname), ' and ')
              from unnest(con.conkey, con.confkey) k(c, p)
              join pg_attribute ca on ca.attrelid = con.conrelid and ca.attnum = k.c
              join pg_attribute pa on pa.attrelid = con.confrelid and pa.attnum = k.p) as matches
      from pg_constraint con
     where con.contype = 'f'
       and con.conrelid in (select x::regclass from jsonb_array_elements_text(cfg -> 'tables') x)
  loop
    execute format('select count(*) from %s c where %s and not exists (select 1 from %s p where %s)',
                   r.child, r.filled, r.parent, r.matches) into n;
    if n > 0 then
      raise exception '% filas de % apuntan a datos que no están (regla %).', n, r.child, r.conname;
    end if;
  end loop;

  -- 6. Listo: borrar la tabla de paso.
  drop schema penca_restore cascade;
end
${body};
`;
}

// ─── Probar la copia en una base de juguete ───
//
// Arma una base vacía con el mismo esquema que la de verdad (las migraciones que guarda la copia y las
// mismas columnas en auth.users / auth.identities), corre los archivos de restauración y compara fila
// por fila. Después la desordena (borra filas, borra una cuenta, agrega una cuenta nueva) y restaura de
// nuevo, como pasaría en la base de verdad. Si algo no da igual, tira un error.

export async function verifyBackup(backup, partFiles) {
  const db = await newPglite();
  try {
    await db.exec(`set timezone = ${lit(backup.timezone || "UTC")}`);
    await db.exec(stripPsql(readText(path.join(ROOT, "scripts", "sql", "supabase-stub.sql"))));
    await buildAuthTables(db, backup.auth_ddl ?? {});
    const migrations = backup.migrations?.length
      ? backup.migrations
      : repoMigrations().map((f) => ({ statements: [readText(f)] }));
    for (const m of migrations) for (const s of m.statements) await db.exec(s);

    const parts = partFiles.map(readText);
    for (const sql of parts) await db.exec(sql); // como en un proyecto nuevo
    await compareWithBackup(db, backup);
    await scramble(db, backup); // como en la misma base, con cambios posteriores a la copia
    for (const sql of parts) await db.exec(sql);
    await compareWithBackup(db, backup);
    const { rows } = await db.query("select to_regnamespace('penca_restore') is not null as quedo");
    if (rows[0].quedo) throw new Error("Quedó la tabla de paso penca_restore.");
  } finally {
    await db.close();
  }
}

async function buildAuthTables(db, ddl) {
  const names = Object.keys(ddl);
  const isFk = (def) => /^FOREIGN KEY/i.test(def);
  const col = (c, withDefault) => {
    let s = `${ident(c.name)} ${/^auth\./.test(c.type) ? "text" : c.type}`;
    if (c.generated) s += ` generated always as (${c.default}) stored`;
    else if (withDefault && c.default) s += ` default ${c.default}`;
    if (c.not_null) s += " not null";
    return s;
  };
  for (const name of names) await db.exec(`drop table if exists ${name} cascade`);
  for (const name of names) {
    const { columns, constraints, unique_indexes } = ddl[name];
    try {
      await db.exec(`create table ${name} (${columns.map((c) => col(c, true)).join(", ")})`);
    } catch {
      await db.exec(`create table ${name} (${columns.map((c) => col(c, false)).join(", ")})`);
    }
    for (const def of constraints.filter((d) => !isFk(d))) await db.exec(`alter table ${name} add ${def}`);
    for (const def of unique_indexes) await db.exec(def);
  }
  for (const name of names) {
    for (const def of ddl[name].constraints.filter(isFk)) {
      if (names.includes(/REFERENCES\s+([^\s(]+)/i.exec(def)?.[1])) await db.exec(`alter table ${name} add ${def}`);
    }
  }
}

async function compareWithBackup(db, backup) {
  for (const t of backup.tables) {
    const { rows } = await db.query(
      `with copia as (select x::jsonb as fila from jsonb_array_elements_text($1::jsonb) x),
            base as (select to_jsonb(penca_row) as fila from ${t.name} penca_row)
       select (select count(*) from (select fila from copia except all select fila from base) a)::int as faltan,
              (select count(*) from (select fila from base except all select fila from copia) b)::int as sobran`,
      [JSON.stringify(backup.rows[t.name])],
    );
    const { faltan, sobran } = rows[0];
    if (faltan || sobran) {
      throw new Error(`En ${t.name}, ${faltan} filas de la copia no quedaron iguales y quedaron ${sobran} filas de más.`);
    }
  }
}

async function scramble(db, backup) {
  await db.exec("set session_replication_role = replica");
  try {
    for (const t of backup.tables.filter((t) => t.name.startsWith("public."))) {
      await db.exec(`delete from ${t.name} where ctid in (select ctid from ${t.name} limit 1)`);
    }
    const users = backup.rows["auth.users"] ?? [];
    if (users.length) {
      const { id } = JSON.parse(users[0]);
      if (backup.rows["auth.identities"]) await db.query("delete from auth.identities where user_id = $1", [id]);
      await db.query("delete from auth.users where id = $1", [id]);
    }
    try {
      // Alguien que se registró después de la copia. Si auth.users pidiera más columnas, se saltea.
      await db.exec(`insert into auth.users (id, email) values (gen_random_uuid(), 'se-sumo-despues@prueba.invalid')`);
    } catch {}
  } finally {
    await db.exec("set session_replication_role = origin");
  }
}

// ─── Textos ───

const LABELS = [
  ["auth.users", "cuenta", "cuentas"],
  ["public.tournaments", "torneo", "torneos"],
  ["public.groups", "grupo", "grupos"],
  ["public.matches", "partido", "partidos"],
  ["public.predictions", "pronóstico", "pronósticos"],
];

export function friendlyCounts(counts) {
  return LABELS.filter(([t]) => t in counts)
    .map(([t, one, many]) => `${counts[t]} ${Number(counts[t]) === 1 ? one : many}`)
    .join(", ");
}

export function countsOf(backup) {
  return Object.fromEntries(backup.tables.map((t) => [t.name, t.count]));
}

export function localTime(iso) {
  const d = new Date(iso);
  const p2 = (n) => String(n).padStart(2, "0");
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

export function writeReadme(dir, backup, files, problem) {
  const width = Math.max(...backup.tables.map((t) => t.name.length));
  const text = `COPIA DE LA BASE DE LA PENCA

Hecha:     ${localTime(backup.taken_at)} (hora de esta compu)
Proyecto:  ${backup.project.name} (${backup.project.ref})
Contiene:  ${friendlyCounts(countsOf(backup))}
Prueba:    ${problem ? `FALLÓ (${problem}). No la des por buena.` : "OK. Se restauró en una base de prueba y los datos quedaron iguales."}

OJO: tiene datos personales (emails y contraseñas cifradas).
No la compartas, no la mandes por chat y no la subas a GitHub.

Qué hay en esta carpeta
- copia.json: todos los datos, para los programas.
- ${files.map((f) => path.basename(f)).join(", ")}: los pasos para volver la base a como estaba.

Cómo restaurar
Las instrucciones están en docs/BACKUP.md, en la carpeta del proyecto de la penca.
En corto, desde esa carpeta:

    npm run db:restore -- "${dir}"

Filas por tabla
${backup.tables.map((t) => `  ${t.name.padEnd(width)}  ${t.count}`).join("\n")}
`;
  writeFileSync(path.join(dir, "LEEME.txt"), text);
}
