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

/** Dominios que no existen en internet: sirven en la compu, no para links ni para contactos. */
const NOT_PUBLIC = /^(localhost|127\.0\.0\.1|\[::1\])$|\.(local|localhost|test|invalid|example|internal)$/i;

/** Dominio de un link (https://…) o de un correo (mailto:…), o null si no se entiende. */
function hostOf(value: string): string | null {
  try {
    const u = new URL(value);
    if (u.protocol === "mailto:") return u.pathname.split("@")[1]?.toLowerCase() || null;
    return u.hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

const isPublic = (value: string) => { const h = hostOf(value); return !!h && h.includes(".") && !NOT_PUBLIC.test(h); };

/**
 * Dirección pública de la app (links de invitación, contacto de los avisos). Manda NEXT_PUBLIC_SITE_URL;
 * si falta, o en Vercel quedó apuntando a la compu, usa el dominio de producción que da Vercel.
 */
export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const vercel = (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL)?.trim();
  const fromVercel = vercel ? `https://${vercel.replace(/^https?:\/\//, "")}` : undefined;
  const url = configured && (isPublic(configured) || !fromVercel) ? configured : fromVercel ?? "http://localhost:3000";
  return url.replace(/\/+$/, "");
}

/**
 * Contacto que viaja en cada aviso push (VAPID "sub"). Apple rechaza con 403 BadJwtToken los que no son
 * un dominio real, como mailto:admin@penca.local, y a los iPhone no les llega nada. Si VAPID_SUBJECT no sirve,
 * se usa la dirección de la app.
 */
export function vapidSubject(): string {
  const configured = process.env.VAPID_SUBJECT?.trim();
  if (configured && /^(mailto|https):/i.test(configured) && isPublic(configured)) return configured;
  const site = siteUrl();
  if (site.startsWith("https://") && isPublic(site)) return site;
  // En la compu: sirve para Android y compu; Apple igual necesita un dominio real.
  return configured || "mailto:admin@example.com";
}

export function apiDailyLimit(): number {
  const n = Number(process.env.API_FOOTBALL_DAILY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 100) : 90;
}

/** Los usuarios con usuario/contraseña usan un email sintético interno (Supabase Auth exige email). */
export const USERNAME_EMAIL_DOMAIN = "usuarios.penca.local";
export const usernameToEmail = (u: string) => `${u.trim().toLowerCase()}@${USERNAME_EMAIL_DOMAIN}`;
