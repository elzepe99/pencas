import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { isDemoMode, apiDailyLimit } from "@/lib/env";
import { getFootballApi } from "@/lib/sync/client";
import { runSync } from "@/lib/sync/runner";
import { createSupabaseSyncStore } from "@/lib/sync/supabaseStore";
import { createSupabasePushStore } from "@/lib/push/supabaseStore";
import { notifyIfConfigured } from "@/lib/push/webpush";
import { createSupabaseAdmin } from "@/lib/supabase/server";

// Sync con API-Football + avisos push, para un cron externo (cada 5 min):
//   curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/sync
// Opcional: ?tournament=<uuid> fuerza el refresco del fixture de ese torneo.
export const dynamic = "force-dynamic";

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !got) return false;
  const a = Buffer.from(secret), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (isDemoMode()) return NextResponse.json({ error: "En modo demo la sync se corre desde el panel Admin" }, { status: 400 });
  const tournament = req.nextUrl.searchParams.get("tournament");
  const admin = createSupabaseAdmin();
  const store = createSupabaseSyncStore(admin);
  const summary = await runSync({ store, api: getFootballApi(await store.anchor()), dailyLimit: apiDailyLimit(), force: tournament ? { tournamentId: tournament } : undefined });
  // Después de la sync: avisos push (antes del cierre y resultados), si hay claves VAPID.
  summary.notifications = await notifyIfConfigured(createSupabasePushStore(admin));
  return NextResponse.json(summary, { status: summary.errors.length ? 502 : 200 });
}
