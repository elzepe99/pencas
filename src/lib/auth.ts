import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getRepo } from "@/lib/data";
import type { Me } from "@/lib/data/types";
import { isDemoMode } from "@/lib/env";

export const INVITE_COOKIE = "penca_invite";

/** Para páginas que requieren sesión. Si falta el nombre (primer login con Google), pasa por bienvenida. */
export async function requireMe(opts: { allowOnboarding?: boolean } = {}): Promise<Me> {
  const me = await (await getRepo()).getMe();
  if (!me) redirect("/login");
  if (!me.onboarded && !opts.allowOnboarding) redirect("/bienvenida");
  return me;
}

export async function requireAdmin(): Promise<Me> {
  const me = await requireMe();
  if (me.role !== "admin") redirect("/");
  return me;
}

/** Si había un link de invitación pendiente (entró sin sesión), lo usa y devuelve a dónde ir. */
export async function consumePendingInvite(): Promise<string | null> {
  const store = await cookies();
  const code = store.get(INVITE_COOKIE)?.value;
  if (!code) return null;
  store.delete(INVITE_COOKIE);
  try {
    const id = await (await getRepo()).joinGroup(code);
    return `/grupos/${id}?bienvenida=1`;
  } catch {
    return null;
  }
}

/** Marca como admin global al email configurado en PENCA_BOOTSTRAP_ADMIN_EMAIL (primer admin). */
export async function ensureBootstrapAdmin(userId: string, email: string | null | undefined) {
  const target = process.env.PENCA_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  if (isDemoMode() || !target || !email || email.toLowerCase() !== target) return;
  const { createSupabaseAdmin } = await import("@/lib/supabase/server");
  await createSupabaseAdmin().from("profiles").update({ role: "admin" }).eq("id", userId).eq("role", "player");
}

// Límite simple de intentos de login por usuario (además del rate limit de Supabase Auth por IP).
const attempts = new Map<string, number[]>();
export function loginRateLimited(key: string, max = 5, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const list = (attempts.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  attempts.set(key, list);
  return list.length > max;
}
