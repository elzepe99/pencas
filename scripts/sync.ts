// Sync de partidos desde la terminal o un cron del sistema:
//   npm run sync                       → corre lo que toque (vivo / fixture cada 2 h) y manda los avisos push
//   npm run sync -- --tournament <id>  → fuerza el fixture de un torneo
// Lee .env.local / .env. Fuente: FOOTBALL_PROVIDER (con Highlightly o ESPN, solo corre con --tournament).
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { getFootballApi } from "../src/lib/sync/client";
import { runSync } from "../src/lib/sync/runner";
import { createSupabaseSyncStore } from "../src/lib/sync/supabaseStore";
import { createSupabasePushStore } from "../src/lib/push/supabaseStore";
import { notifyIfConfigured } from "../src/lib/push/webpush";

for (const f of [".env.local", ".env"]) {
  const p = path.resolve(__dirname, "..", f);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env.local");
  const i = process.argv.indexOf("--tournament");
  const force = i > 0 ? { tournamentId: process.argv[i + 1] } : undefined;
  const db = createClient(url, key, { auth: { persistSession: false } });
  const store = createSupabaseSyncStore(db);
  const limit = Number(process.env.API_FOOTBALL_DAILY_LIMIT) || 90;
  const summary = await runSync({ store, api: getFootballApi(await store.anchor()), dailyLimit: Math.min(limit, 100), force });
  summary.notifications = await notifyIfConfigured(createSupabasePushStore(db));
  console.log(JSON.stringify(summary, null, 2));
  if (summary.errors.length) process.exit(1);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
