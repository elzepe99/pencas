// Copia de seguridad de la base del proyecto de Supabase enlazado (producción). Ver docs/BACKUP.md.
//
//   npm run db:backup                        → guarda una copia con fecha en Documentos\penca-copias
//   npm run db:backup -- --carpeta "<dir>"   → la guarda en otra carpeta (nunca adentro del proyecto)
//   npm run db:backup -- --prueba            → prueba todo con datos de ejemplo, sin conectarse a Supabase

import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  DEFAULT_DIR,
  FriendlyError,
  assertOutsideRepo,
  countsOf,
  exampleDatabase,
  exportDatabase,
  friendlyCounts,
  linkedProject,
  makeBackup,
  pgliteRemote,
  supabaseRemote,
} from "./lib.mjs";
import { restoreBackup } from "./restore.mjs";

// Prueba de punta a punta con los datos de ejemplo de supabase/seed.sql, en memoria: copiar, cambiar
// la base como si pasara el tiempo, restaurar con el mismo camino que `npm run db:restore` y comprobar
// que quedó igual que en la copia. No se conecta a Supabase.
async function selfTest() {
  console.log("Modo prueba: datos de ejemplo (supabase/seed.sql) en una base de juguete. No se conecta a Supabase.\n");
  const db = await exampleDatabase();
  const remote = pgliteRemote(db);
  const project = { ref: "ejemplo", name: "datos de ejemplo" };
  const root = mkdtempSync(path.join(os.tmpdir(), "penca-copia-prueba-"));
  const log = (s) => console.log(s ? `  ${s}` : "");
  try {
    const first = await makeBackup({ remote, project, root, log });
    if (first.problem) throw new Error(`La prueba de restaurar la copia falló: ${first.problem}`);
    console.log(`✔ Copia guardada y probada: ${friendlyCounts(countsOf(first.backup))}.\n`);

    // Pasa el tiempo: alguien se registra, se pierden pronósticos, se pisa un resultado y un torneo,
    // y se borra una cuenta que estaba en la copia (con todo lo suyo).
    await db.exec(`
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
              'se-sumo-despues@ejemplo.invalid', 'x', now(), '{"provider":"email"}', '{"name":"Se sumó después"}', now(), now());
      delete from public.predictions where id in (select id from public.predictions order by id limit 10);
      update public.matches set home_goals_90 = 9, away_goals_90 = 9, status = 'finished'
       where id = (select id from public.matches order by id limit 1);
      update public.tournaments set name = 'Torneo pisado' where id = (select id from public.tournaments order by id limit 1);
      delete from auth.users where id = (select p.id from public.profiles p
        where not exists (select 1 from public.memberships m where m.user_id = p.id and m.role = 'admin') order by p.id limit 1);
    `);

    const r = await restoreBackup({ dir: first.dir, remote, project, confirm: async () => true, safetyRoot: root, log });
    if (!r.done) throw new Error("La restauración no se hizo.");

    // Una copia nueva de la base restaurada tiene que dar exactamente igual que la primera.
    const again = await exportDatabase(remote);
    const diff = first.backup.tables
      .filter((t) => JSON.stringify(first.backup.rows[t.name]) !== JSON.stringify(again.rows[t.name]))
      .map((t) => `${t.name} (${again.rows[t.name]?.length ?? 0} filas; la copia tiene ${t.count})`);
    if (diff.length) throw new Error(`Después de restaurar, no quedaron iguales: ${diff.join(", ")}`);
    console.log("\n✔ Todo anduvo: copiar, probar, restaurar encima de una base cambiada y volver a copiar da lo mismo.");
  } finally {
    await db.close();
    rmSync(root, { recursive: true, force: true });
  }
}

async function main(argv) {
  let carpeta = null;
  let prueba = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--prueba") prueba = true;
    else if (argv[i] === "--carpeta" && argv[i + 1]) carpeta = argv[++i];
    else throw new FriendlyError(`No entiendo: ${argv[i]}. Ver docs/BACKUP.md.`);
  }

  console.log("Copia de seguridad de la penca\n");
  if (prueba) return selfTest();

  const project = linkedProject();
  if (!project) throw new FriendlyError("Esta carpeta no está enlazada a un proyecto de Supabase (falta supabase/.temp/project-ref).");
  const root = path.resolve(carpeta ?? DEFAULT_DIR);
  assertOutsideRepo(root);
  console.log(`Proyecto: ${project.name} (${project.ref})`);
  const remote = supabaseRemote();
  try {
    const r = await makeBackup({ remote, project, root });
    if (r.problem) {
      console.error(`\n✘ La copia se guardó, pero la prueba de restaurarla falló:\n  ${r.problem}\n  Carpeta: ${r.dir}\n  No la des por buena: pedile a Claude que lo revise (ver docs/BACKUP.md).`);
      process.exitCode = 1;
      return;
    }
    console.log(`\n✔ Copia lista y probada.`);
    console.log(`  Carpeta:  ${r.dir}`);
    console.log(`  Contiene: ${friendlyCounts(countsOf(r.backup))}`);
    console.log("  Ojo: tiene emails y contraseñas cifradas. No la compartas ni la subas a GitHub.");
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
