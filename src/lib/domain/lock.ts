import type { MatchStatus } from "./types";

export interface LockableMatch {
  kickoffAt: string | Date | null;
  status: MatchStatus;
  homeTeamId: string | null;
  awayTeamId: string | null;
}

const toMs = (d: string | Date) => (typeof d === "string" ? Date.parse(d) : d.getTime());

/**
 * ¿Se puede crear o cambiar el pronóstico? Solo hasta el kickoff, con la hora del servidor.
 * Un partido sin cruce definido o sin horario no se puede pronosticar.
 */
export function isPredictionOpen(m: LockableMatch, now: Date): boolean {
  if (m.status !== "scheduled") return false;
  if (!m.homeTeamId || !m.awayTeamId || !m.kickoffAt) return false;
  return now.getTime() < toMs(m.kickoffAt);
}

/** Las fases previas no cuentan para el cierre de campeón y goleador: todavía faltan casi todos los equipos. */
export const isPreliminaryPhase = (name: string) => /^fase previa/i.test(name.trim());

/** Cuándo cierran campeón y goleador, para completar "Cierra …". */
export const specialsCloseLabel = (phases: { name: string }[]) => (phases.some((p) => isPreliminaryPhase(p.name)) ? "al empezar la fase de grupos" : "con el primer partido");

/**
 * Los especiales (campeón y goleador) cierran al empezar el torneo, sin contar las fases previas.
 * Null = todavía no se sabe cuándo empieza.
 */
export function areSpecialsOpen(firstKickoff: string | Date | null, now: Date): boolean {
  if (!firstKickoff) return true;
  return now.getTime() < toMs(firstKickoff);
}

/** ¿Se ven los pronósticos de los demás? Recién cuando el partido cierra. */
export function arePredictionsPublic(m: Pick<LockableMatch, "kickoffAt" | "status">, now: Date): boolean {
  if (m.status === "live" || m.status === "finished") return true;
  if (!m.kickoffAt) return false;
  return now.getTime() >= toMs(m.kickoffAt);
}

/** Un partido dura unas 2 h con entretiempo y descuento; pasado esto ya debería haber resultado. */
const EXPECTED_END_MS = 150 * 60 * 1000;

/** Ya debería haber terminado y no tenemos el resultado (los datos se actualizan a pedido, no en vivo). */
export function isAwaitingResult(m: Pick<LockableMatch, "kickoffAt" | "status"> & { hasResult: boolean }, now: Date): boolean {
  if (!m.kickoffAt || toMs(m.kickoffAt) + EXPECTED_END_MS >= now.getTime()) return false;
  return m.status === "scheduled" || m.status === "live" || (m.status === "finished" && !m.hasResult);
}

/** Etiqueta corta del tiempo que falta para el cierre ("2 h 15 min", "3 días"). */
export function timeLeftLabel(kickoffAt: string | Date, now: Date): string {
  const ms = toMs(kickoffAt) - now.getTime();
  if (ms <= 0) return "Cerrado";
  const min = Math.floor(ms / 60000);
  if (min < 60) return `${Math.max(min, 1)} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${String(min % 60).padStart(2, "0")} min`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 día" : `${d} días`;
}

/** Menos de 3 h para el cierre: lo marcamos como urgente. */
export function isClosingSoon(kickoffAt: string | Date, now: Date): boolean {
  const ms = toMs(kickoffAt) - now.getTime();
  return ms > 0 && ms < 3 * 3600 * 1000;
}
