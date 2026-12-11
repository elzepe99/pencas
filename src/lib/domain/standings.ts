import { outcomeOf } from "./scoring";
import { isScorerHit } from "./scorers";
import type { MatchStatus, Score, ScoringConfig } from "./types";

export interface StandingsInput {
  members: { userId: string; name: string }[];
  /** kickoffAt: para las flechas, que comparan con la tabla antes del último día con partidos. */
  matches: { id: string; status: MatchStatus; result: Score | null; kickoffAt?: string | null }[];
  predictions: { userId: string; matchId: string; home: number; away: number }[];
  specials?: { userId: string; championTeamId: string | null; scorerName: string | null }[];
  tournamentResult?: { championTeamId: string | null; topScorers: string[] } | null;
  scoring: ScoringConfig;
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

// Día del partido en Uruguay ("2027-04-10"). Mismo criterio que la base (recalc_group).
const dayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(new Date(iso));

type Tally = { points: number; exactHits: number; outcomeHits: number };
const behind = (a: Tally, b: Tally) => b.points - a.points || b.exactHits - a.exactHits || b.outcomeHits - a.outcomeHits;

/** Puestos con empate compartido (1, 1, 3). `rows` ya ordenadas de mejor a peor. */
function sharedRanks(rows: Tally[]): number[] {
  const out: number[] = [];
  rows.forEach((r, i) => out.push(i > 0 && behind(rows[i - 1], r) === 0 ? out[i - 1] : i + 1));
  return out;
}

/**
 * Tabla de un grupo. Orden: puntos > exactos > aciertos de ganador; si siguen iguales comparten el puesto
 * (en la lista van por nombre). Solo cuentan partidos terminados con resultado cargado.
 * Flechas (prevRank): el puesto que tenía cada uno antes del último día con resultados, sin campeón ni goleador.
 * No depende de cuántas veces se recalcule ni de quién se sume al grupo. Null si todavía no hubo un día anterior.
 */
export function computeStandings(input: StandingsInput): StandingRow[] {
  const finished = new Map<string, Score>();
  const days = new Map<string, string | null>();
  for (const m of input.matches) if (m.status === "finished" && m.result) { finished.set(m.id, m.result); days.set(m.id, m.kickoffAt ? dayOf(m.kickoffAt) : null); }
  const known = [...days.values()].filter((d): d is string => !!d).sort();
  const lastDay = known.at(-1) ?? null;
  const before = (matchId: string) => { const d = days.get(matchId); return !!d && !!lastDay && d < lastDay; };
  const hasPrevious = known.some((d) => d < lastDay!);
  const prev = new Map<string, Tally>();

  const rows = new Map<string, StandingRow>();
  for (const mb of input.members) {
    rows.set(mb.userId, {
      userId: mb.userId, name: mb.name, points: 0, exactHits: 0, outcomeHits: 0,
      championHit: false, scorerHit: false, rank: 0, prevRank: null,
    });
    prev.set(mb.userId, { points: 0, exactHits: 0, outcomeHits: 0 });
  }

  for (const p of input.predictions) {
    const row = rows.get(p.userId);
    const result = finished.get(p.matchId);
    if (!row || !result) continue;
    const o = outcomeOf({ home: p.home, away: p.away }, result);
    const old = before(p.matchId) ? prev.get(p.userId)! : null;
    if (o === "exact") { row.points += input.scoring.exact; row.exactHits += 1; if (old) { old.points += input.scoring.exact; old.exactHits += 1; } }
    else if (o === "outcome") { row.points += input.scoring.outcome; row.outcomeHits += 1; if (old) { old.points += input.scoring.outcome; old.outcomeHits += 1; } }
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
  const sorted = [...rows.values()].sort((a, b) => behind(a, b) || collator.compare(a.name, b.name));
  sharedRanks(sorted).forEach((rank, i) => { sorted[i].rank = rank; });
  if (hasPrevious) {
    const ids = [...prev.keys()].sort((a, b) => behind(prev.get(a)!, prev.get(b)!));
    const ranks = sharedRanks(ids.map((id) => prev.get(id)!));
    const prevRankOf = new Map(ids.map((id, i) => [id, ranks[i]]));
    for (const r of sorted) r.prevRank = prevRankOf.get(r.userId) ?? null;
  }
  return sorted;
}

/** Movimiento en la tabla: positivo = subió. */
export function rankDelta(row: Pick<StandingRow, "rank" | "prevRank">): number {
  return row.prevRank == null ? 0 : row.prevRank - row.rank;
}
