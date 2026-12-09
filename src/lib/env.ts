/** Modo demo: sin Supabase, datos en memoria. Se activa con PENCA_DEMO=1 o si faltan las variables de Supabase. */
export function isDemoMode(): boolean {
  if (process.env.PENCA_DEMO === "1") return true;
  return !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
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
