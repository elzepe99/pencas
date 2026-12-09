import type { GroupSummary, Tournament } from "@/lib/data/types";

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

export const statusLabel: Record<Tournament["status"], string> = { live: "En curso", upcoming: "Próximo", finished: "Terminado" };
