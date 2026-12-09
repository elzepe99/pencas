import { outcomeOf } from "./scoring";
import { isScorerHit } from "./scorers";
import type { MatchStatus, Score, ScoringConfig } from "./types";

export interface StandingsInput {
  members: { userId: string; name: string }[];
  matches: { id: string; status: MatchStatus; result: Score | null }[];
  predictions: { userId: string; matchId: string; home: number; away: number }[];
  specials?: { userId: string; championTeamId: string | null; scorerName: string | null }[];
  tournamentResult?: { championTeamId: string | null; topScorers: string[] } | null;
  scoring: ScoringConfig;
  /** Posiciones anteriores, para calcular la flecha de subida/bajada. */
  previousRanks?: Record<string, number | null>;
}

export interface StandingRow {
  userId: string;
  name: string;
  points: number;
  exactHits: number;
  outcomeHits: number;
  championHit: boolean;
  scorerHit: boolean;
  rank: number;
  prevRank: number | null;
}

/**
 * Tabla de un grupo. Orden: puntos > exactos > aciertos de ganador > alfabético.
 * Solo cuentan partidos terminados con resultado cargado.
 */
export function computeStandings(input: StandingsInput): StandingRow[] {
  const finished = new Map<string, Score>();
  for (const m of input.matches) if (m.status === "finished" && m.result) finished.set(m.id, m.result);

  const rows = new Map<string, StandingRow>();
  for (const mb of input.members) {
    rows.set(mb.userId, {
      userId: mb.userId, name: mb.name, points: 0, exactHits: 0, outcomeHits: 0,
      championHit: false, scorerHit: false, rank: 0, prevRank: input.previousRanks?.[mb.userId] ?? null,
    });
  }

  for (const p of input.predictions) {
    const row = rows.get(p.userId);
    const result = finished.get(p.matchId);
    if (!row || !result) continue;
    const o = outcomeOf({ home: p.home, away: p.away }, result);
    if (o === "exact") { row.points += input.scoring.exact; row.exactHits += 1; }
    else if (o === "outcome") { row.points += input.scoring.outcome; row.outcomeHits += 1; }
  }

  const tr = input.tournamentResult;
  if (tr) {
    for (const s of input.specials ?? []) {
      const row = rows.get(s.userId);
      if (!row) continue;
      if (tr.championTeamId && s.championTeamId === tr.championTeamId) { row.championHit = true; row.points += input.scoring.champion; }
      if (isScorerHit(s.scorerName, tr.topScorers)) { row.scorerHit = true; row.points += input.scoring.scorer; }
    }
  }

  const collator = new Intl.Collator("es", { sensitivity: "base" });
  const sorted = [...rows.values()].sort((a, b) =>
    b.points - a.points || b.exactHits - a.exactHits || b.outcomeHits - a.outcomeHits || collator.compare(a.name, b.name),
  );
  sorted.forEach((r, i) => { r.rank = i + 1; });
  return sorted;
}

/** Movimiento en la tabla: positivo = subió. */
export function rankDelta(row: Pick<StandingRow, "rank" | "prevRank">): number {
  return row.prevRank == null ? 0 : row.prevRank - row.rank;
}
