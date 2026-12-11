// Vuelve la base del proyecto de Supabase enlazado a como estaba en una copia. Ver docs/BACKUP.md.
//
//   npm run db:restore                                         → lista las copias guardadas
//   npm run db:restore -- "<carpeta de la copia>"              → restaura (pide confirmación y antes guarda una copia de cómo está hoy)
//   npm run db:restore -- "<carpeta de la copia>" --prueba     → solo prueba la copia en una base de juguete; no toca nada
//   npm run db:restore -- "<carpeta>" --sin-copia-previa       → restaura sin guardar antes cómo está hoy (solo si esa copia falla)

import path from "node:path";
import readline from "node:readline/promises";
import { pathToFileURL } from "node:url";
import {
  DEFAULT_DIR,
  FriendlyError,
  countsOf,
  friendlyCounts,
  linkedProject,
  listBackups,
  lit,
  loadBackup,
  localTime,
  makeBackup,
  supabaseRemote,
  verifyBackup,
} from "./lib.mjs";

const LABELS = {
  "auth.users": "cuentas",
  "public.tournaments": "torneos",
  "public.groups": "grupos",
  "public.memberships": "miembros de grupos",
  "public.matches": "partidos",
  "public.predictions": "pronósticos",
  "public.special_predictions": "campeón y goleador",
};

// Cómo está la base hoy (solo lectura): qué tablas y migraciones tiene, cuántas filas, qué cuentas no
// están en la copia y si quedó la tabla de paso de una restauración anterior.
async function inspect(remote, backup) {
  const names = backup.tables.map((t) => t.name);
  const [e] = await remote.read(`select json_build_object(
      'exists', (select json_object_agg(t, to_regclass(t) is not null) from unnest(array[${names.map(lit).join(", ")}]::text[]) t),
      'has_migrations', to_regclass('supabase_migrations.schema_migrations') is not null,
      'staging_left', to_regnamespace('penca_restore') is not null
    )::text as info`);
  const base = JSON.parse(e.info);
  const present = names.filter((n) => base.exists[n]);
  const hasUsers = present.includes("auth.users");
  const ids = `array[${(backup.rows["auth.users"] ?? []).map((r) => lit(JSON.parse(r).id)).join(", ")}]::uuid[]`;
  const counts = present.length
    ? `(select json_object_agg(k, n) from (${present.map((n) => `select ${lit(n)} as k, (select count(*) from ${n}) as n`).join(" union all ")}) z)`
    : "'{}'::json";
  const [c] = await remote.read(`select json_build_object(
      'counts', ${counts},
      'extra_users', ${hasUsers ? `(select coalesce(json_agg(coalesce(email, id::text) order by created_at), '[]'::json) from auth.users where not (id = any (${ids})))` : "'[]'::json"},
      'missing_users', ${hasUsers ? `(select count(*) from unnest(${ids}) i where not exists (select 1 from auth.users u where u.id = i))` : "0"},
      'migrations', ${base.has_migrations ? "(select coalesce(json_agg(version order by version), '[]'::json) from supabase_migrations.schema_migrations)" : "'[]'::json"}
    )::text as info`);
  const now = JSON.parse(c.info);
  return {
    counts: now.counts ?? {},
    extraUsers: now.extra_users,
    missingUsers: Number(now.missing_users),
    missingTables: names.filter((n) => !base.exists[n]),
    missingMigrations: (backup.migrations ?? []).map((m) => m.version).filter((v) => !now.migrations.includes(v)),
    stagingLeft: base.staging_left,
  };
}

export async function restoreBackup({ dir, remote, project, confirm, safetyRoot = DEFAULT_DIR, safetyCopy = true, log = console.log }) {
  const { backup, files } = loadBackup(dir);
  log(`Copia:         ${localTime(backup.taken_at)} · ${backup.project.name} (${backup.project.ref})`);
  log(`Restaurar en:  ${project.name} (${project.ref})${project.ref === backup.project.ref ? "" : "  ← otro proyecto que el de la copia"}`);

  // 1. Mirar cómo está la base hoy (solo lectura).
  const before = await inspect(remote, backup);
  if (before.missingTables.length || before.missingMigrations.length) {
    const what = [...before.missingTables, ...before.missingMigrations.map((v) => `migración ${v}`)].join(", ");
    throw new FriendlyError(`Esa base todavía no tiene el esquema de la penca (falta: ${what}). Primero corré:\n\n    npx supabase db push\n\ny volvé a probar. No se cambió nada.`);
  }

  // 2. Contar qué va a pasar.
  log("\nSe va a reemplazar TODO lo de la penca por lo de la copia:");
  log(`  ${"".padEnd(20)} ${"hoy".padStart(6)}   copia`);
  for (const [t, label] of Object.entries(LABELS)) {
    if (!(t in before.counts)) continue;
    log(`  ${label.padEnd(20)} ${String(before.counts[t]).padStart(6)}   ${countsOf(backup)[t] ?? 0}`);
  }
  if (before.extraUsers.length) {
    log(`\nEstas cuentas se crearon después de la copia y se borran (tendrían que registrarse de nuevo):\n  ${before.extraUsers.join("\n  ")}`);
  }
  log("Las cuentas que están en la copia quedan como hoy, con su contraseña de hoy.");
  log(safetyCopy ? "Antes de tocar nada guardo una copia de cómo está hoy, por si te arrepentís." : "OJO: no se va a guardar antes una copia de cómo está hoy.");

  // 3. Confirmar.
  if (!(await confirm())) {
    log("\nCancelado: no se cambió nada.");
    return { done: false };
  }

  // 4. Copia de cómo está hoy.
  let safety = null;
  if (safetyCopy) {
    log("");
    safety = await makeBackup({ remote, project, root: safetyRoot, suffix: "_antes-de-restaurar", log });
    if (safety.problem) {
      throw new FriendlyError(`No pude probar la copia de cómo está hoy (${safety.problem}). No restauré nada.\nSi igual querés seguir, repetí el comando agregando --sin-copia-previa al final.`);
    }
  }

  // 5. Restaurar: las partes, en orden. Solo la última cambia la base, y lo hace en un solo paso.
  log("");
  for (const [i, file] of files.entries()) {
    log(`→ Restaurando: parte ${i + 1} de ${files.length}…`);
    await remote.runFile(file);
  }

  // 6. Chequear (solo lectura).
  const after = await inspect(remote, backup);
  const wrong = backup.tables
    .filter((t) => t.name.startsWith("public.") || t.name === "auth.users")
    .filter((t) => Number(after.counts[t.name]) !== t.count)
    .map((t) => `${t.name}: ${after.counts[t.name]} en vez de ${t.count}`);
  if (wrong.length || after.missingUsers || after.stagingLeft) {
    const extra = [...wrong, after.missingUsers ? `${after.missingUsers} cuentas de la copia no están` : "", after.stagingLeft ? "quedó la tabla de paso penca_restore" : ""];
    throw new FriendlyError(`La restauración terminó pero algo no coincide: ${extra.filter(Boolean).join("; ")}.`);
  }
  return { done: true, safety, backup };
}

async function askConfirm() {
  if (!process.stdin.isTTY) {
    console.log("\nEsto pide confirmación: corrélo vos en una terminal.");
    return false;
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question("\nPara seguir, escribí RESTAURAR y apretá Enter (cualquier otra cosa cancela): ");
    return answer.trim().toUpperCase() === "RESTAURAR";
  } finally {
    rl.close();
  }
}

async function main(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith("--")));
  const [dirArg, ...rest] = argv.filter((a) => !a.startsWith("--"));
  const unknown = [...flags].filter((f) => !["--prueba", "--sin-copia-previa"].includes(f));
  if (unknown.length || rest.length) throw new FriendlyError(`No entiendo: ${[...unknown, ...rest].join(" ")}. Ver docs/BACKUP.md.`);

  console.log("Restaurar una copia de la penca\n");
  if (!dirArg) {
    const list = listBackups();
    if (!list.length) return console.log(`No encontré copias en ${DEFAULT_DIR}.`);
    console.log(`Copias guardadas en ${DEFAULT_DIR} (la más nueva primero):\n${list.map((d) => `  ${path.basename(d)}`).join("\n")}`);
    console.log(`\nPara restaurar una:\n  npm run db:restore -- "${list[0]}"`);
    return;
  }
  const dir = path.resolve(dirArg);

  if (flags.has("--prueba")) {
    const { backup, files } = loadBackup(dir);
    console.log(`→ Probando la copia del ${localTime(backup.taken_at)} en una base de prueba (no toca nada)…`);
    await verifyBackup(backup, files);
    console.log(`\n✔ La copia se puede restaurar. Tiene ${friendlyCounts(countsOf(backup))}.`);
    return;
  }

  const project = linkedProject();
  if (!project) throw new FriendlyError("Esta carpeta no está enlazada a un proyecto de Supabase (falta supabase/.temp/project-ref).");
  const remote = supabaseRemote();
  try {
    const r = await restoreBackup({ dir, remote, project, confirm: askConfirm, safetyCopy: !flags.has("--sin-copia-previa") });
    if (!r.done) return;
    console.log(`\n✔ Listo: la base quedó como en la copia del ${localTime(r.backup.taken_at)}.`);
    if (r.safety) console.log(`  Si te arrepentís, la copia de cómo estaba antes está en:\n  ${r.safety.dir}`);
    console.log("  Entrá a la app y fijate que esté todo bien.");
  } finally {
    await remote.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`\n✘ ${e instanceof FriendlyError ? e.message : e.stack || e.message}`);
    process.exitCode = 1;
  });
}
