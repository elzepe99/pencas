// Goleador del torneo: desempate por goles > asistencias > menos minutos por gol.
// Si sigue el empate, valen todos los empatados.

export interface ScorerCandidate {
  name: string;
  goals: number;
  assists: number;
  minutes: number;
}

/** Normaliza nombres para comparar ("Facundo Torres" == "facundo  torres" == "Facundo Tórres"). */
export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const minutesPerGoal = (c: ScorerCandidate) => (c.goals > 0 ? c.minutes / c.goals : Number.POSITIVE_INFINITY);

function compare(a: ScorerCandidate, b: ScorerCandidate): number {
  if (b.goals !== a.goals) return b.goals - a.goals;
  if (b.assists !== a.assists) return b.assists - a.assists;
  return minutesPerGoal(a) - minutesPerGoal(b);
}

/** Devuelve los nombres que cuentan como goleador (uno, o todos los empatados). */
export function resolveTopScorers(candidates: ScorerCandidate[]): string[] {
  const valid = candidates.filter((c) => c.name.trim() && c.goals > 0);
  if (!valid.length) return [];
  const sorted = [...valid].sort(compare);
  const best = sorted[0];
  return sorted.filter((c) => compare(c, best) === 0).map((c) => c.name.trim());
}

export function isScorerHit(pick: string | null | undefined, topScorers: string[]): boolean {
  if (!pick || !topScorers.length) return false;
  const p = normalizeName(pick);
  return p.length > 0 && topScorers.some((t) => normalizeName(t) === p);
}
