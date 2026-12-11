// Formatos de fecha y hora en español rioplatense, hora de Montevideo.
export const TZ = "America/Montevideo";
const LOCALE = "es-UY";

const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

export function formatTime(iso: string | null): string {
  if (!iso) return "A confirmar";
  return new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

/** "Hoy", "Mañana", "Ayer" o "mar 14 oct". */
export function formatDay(iso: string | null, now = new Date()): string {
  if (!iso) return "A confirmar";
  const d = new Date(iso);
  const k = dayKey(d);
  const diff = Math.round((Date.parse(k) - Date.parse(dayKey(now))) / 86400000);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff === -1) return "Ayer";
  return new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(d).replace(/\./g, "");
}

/** Encabezado de día completo: "Hoy · martes 14 de octubre". */
export function formatDayHeading(iso: string | null, now = new Date()): string {
  if (!iso) return "Fecha a confirmar";
  const d = new Date(iso);
  const long = new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(d);
  const rel = formatDay(iso, now);
  return ["Hoy", "Mañana", "Ayer"].includes(rel) ? `${rel} · ${long}` : long;
}

/** Cuándo se juega, en una línea: "mié 16 dic · 21:00", solo "21:00", o "Horario a confirmar" (sin repetirlo). */
export function formatWhen(iso: string | null, now = new Date(), withDay = true): string {
  if (!iso) return "Horario a confirmar";
  return withDay ? `${formatDay(iso, now)} · ${formatTime(iso)}` : formatTime(iso);
}

export function dayGroupKey(iso: string | null): string {
  return iso ? dayKey(new Date(iso)) : "tbd";
}

export function formatRelative(iso: string | null, now = new Date()): string {
  if (!iso) return "nunca";
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
  const s = Math.round((Date.parse(iso) - now.getTime()) / 1000);
  const abs = Math.abs(s);
  if (abs < 60) return rtf.format(Math.round(s), "second");
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(s / 3600), "hour");
  return rtf.format(Math.round(s / 86400), "day");
}

/** Plurales con Intl (no armamos frases con "s" pegada). */
const pr = new Intl.PluralRules(LOCALE);
export function plural(n: number, forms: { one: string; other: string }): string {
  return (pr.select(n) === "one" ? forms.one : forms.other).replace("#", new Intl.NumberFormat(LOCALE).format(n));
}

/** Para <input type="datetime-local"> en hora de Montevideo. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour") === "24" ? "00" : g("hour")}:${g("minute")}`;
}

/** Interpreta "2027-04-10T19:00" como hora de Montevideo (UTC−3, sin horario de verano). */
export function fromLocalInput(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  return new Date(`${v}:00-03:00`).toISOString();
}
