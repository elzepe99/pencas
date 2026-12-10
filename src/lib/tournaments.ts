import type { GroupSummary, Match, Tournament } from "@/lib/data/types";
import { isAwaitingResult } from "@/lib/domain/lock";

/** Torneo activo: el de ?t=, o el primero en curso donde tengo grupos, o el primero no terminado. */
export function pickTournament(list: Tournament[], groups: GroupSummary[], requested?: string | null): Tournament | null {
  if (requested) {
    const t = list.find((x) => x.id === requested);
    if (t) return t;
  }
  const mine = new Set(groups.map((g) => g.tournamentId));
  const rank = (t: Tournament) => (t.status === "live" ? 0 : t.status === "upcoming" ? 1 : 2) + (mine.has(t.id) ? 0 : 3);
  return [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "es"))[0] ?? null;
}

export const shortName = (t: Pick<Tournament, "name">) => t.name.replace(/^Copa\s+/i, "").replace(/^Campeonato\s+/i, "");

/** Nombre corto; suma la temporada si hay otro torneo que se llama igual ("Uruguayo 2026" y "Uruguayo 2027"). */
export function labelIn(t: Pick<Tournament, "name" | "season">, list: Pick<Tournament, "name" | "season">[]): string {
  const name = shortName(t);
  return list.filter((x) => shortName(x) === name).length > 1 ? `${name} ${t.season}` : name;
}

const H = 3600 * 1000;

/**
 * ¿Le conviene al admin actualizar? Solo en torneos que se actualizan a pedido:
 * si hay partidos que ya terminaron sin resultado, si se juega dentro de 48 h y los horarios tienen más de un día,
 * o si hay cruces definidos sin hora confirmada (no se pueden pronosticar) y pasaron más de 3 días.
 */
export function updateNeeded(t: Pick<Tournament, "source" | "autoSync" | "lastFixtureSyncAt">, matches: Pick<Match, "kickoffAt" | "status" | "result" | "home" | "away">[], now: Date): { reason: "results"; count: number } | { reason: "schedule" } | null {
  if (t.source !== "api" || t.autoSync) return null;
  const count = matches.filter((m) => isAwaitingResult({ ...m, hasResult: !!m.result }, now)).length;
  if (count) return { reason: "results", count };
  const age = t.lastFixtureSyncAt ? now.getTime() - Date.parse(t.lastFixtureSyncAt) : Infinity;
  const soon = matches.some((m) => {
    const left = m.kickoffAt ? Date.parse(m.kickoffAt) - now.getTime() : -1;
    return m.status === "scheduled" && left > 0 && left < 48 * H;
  });
  const noTime = matches.some((m) => m.status === "scheduled" && !m.kickoffAt && m.home && m.away);
  return (soon && age > 24 * H) || (noTime && age > 72 * H) ? { reason: "schedule" } : null;
}

export const statusLabel: Record<Tournament["status"], string> = { live: "En curso", upcoming: "Próximo", finished: "Terminado" };
