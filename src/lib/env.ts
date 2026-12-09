/**
 * URL y clave pública de Supabase. Acepta los dos nombres de la clave: el clásico (anon)
 * y el nuevo del panel de Supabase (publishable). Referencias literales: Next las inlinea en el cliente.
 */
export function supabasePublicEnv(): { url: string | undefined; anonKey: string | undefined } {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || undefined,
    anonKey: (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)?.trim() || undefined,
  };
}

/** Clave con permisos totales (salta RLS). Solo servidor. Acepta service_role o la nueva secret key. */
export function supabaseServiceKey(): string | undefined {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)?.trim() || undefined;
}

/**
 * Modo demo: sin Supabase, datos en memoria y cualquiera entra como admin.
 * Se activa con PENCA_DEMO=1, o en desarrollo si faltan las variables de Supabase.
 * En producción nunca se activa solo: si faltan las variables, la app falla en vez de abrirse a cualquiera.
 */
export function isDemoMode(): boolean {
  if (process.env.PENCA_DEMO === "1") return true;
  if (process.env.NODE_ENV === "production") return false;
  const { url, anonKey } = supabasePublicEnv();
  return !url || !anonKey;
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function apiDailyLimit(): number {
  const n = Number(process.env.API_FOOTBALL_DAILY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 100) : 90;
}

/** Los usuarios con usuario/contraseña usan un email sintético interno (Supabase Auth exige email). */
export const USERNAME_EMAIL_DOMAIN = "usuarios.penca.local";
export const usernameToEmail = (u: string) => `${u.trim().toLowerCase()}@${USERNAME_EMAIL_DOMAIN}`;
