import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { isDemoMode, apiDailyLimit } from "@/lib/env";
import { getFootballApi } from "@/lib/sync/client";
import { runSync } from "@/lib/sync/runner";
import { createSupabaseSyncStore } from "@/lib/sync/supabaseStore";
import { createSupabasePushStore } from "@/lib/push/supabaseStore";
import { notifyIfConfigured } from "@/lib/push/webpush";
import { createSupabaseAdmin } from "@/lib/supabase/server";

// Sync (con Highlightly o ESPN no pide nada: la dispara el admin) + avisos push, para un cron externo (cada 5 min):
//   curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/sync
// Opcional: ?tournament=<uuid> fuerza el refresco del fixture de ese torneo.
export const dynamic = "force-dynamic";

// Espacios o saltos de línea al copiar y pegar la clave no deberían romper la sync.
const clean = (s: string | null | undefined) => (s ?? "").trim().replace(/^["']|["']$/g, "");

function authorized(req: NextRequest, secret: string): boolean {
  const got = clean(req.headers.get("authorization")?.replace(/^\s*Bearer\s+/i, ""));
  if (!got) return false;
  const a = Buffer.from(secret), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const secret = clean(process.env.CRON_SECRET);
  // Distinto del 401 a propósito: así se sabe si falta configurarla en el hosting o si la clave no coincide.
  if (!secret) return NextResponse.json({ error: "CRON_SECRET no está configurada en el servidor (hosting → variables de entorno → redeploy)" }, { status: 503 });
  if (!authorized(req, secret)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (isDemoMode()) return NextResponse.json({ error: "En modo demo la sync se corre desde el panel Admin" }, { status: 400 });
  const tournament = req.nextUrl.searchParams.get("tournament");
  const admin = createSupabaseAdmin();
  const store = createSupabaseSyncStore(admin);
  const summary = await runSync({ store, api: getFootballApi(await store.anchor()), dailyLimit: apiDailyLimit(), force: tournament ? { tournamentId: tournament } : undefined });
  // Después de la sync: avisos push (antes del cierre y resultados), si hay claves VAPID.
  summary.notifications = await notifyIfConfigured(createSupabasePushStore(admin));
  return NextResponse.json(summary, { status: summary.errors.length ? 502 : 200 });
}
