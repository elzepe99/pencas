import type { Outcome, Score, ScoringConfig } from "./types";

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);

/** Compara un pronóstico con el resultado a los 90'. No acumulativo: exacto gana a ganador. */
export function outcomeOf(pred: Score | null | undefined, result: Score | null | undefined): Outcome | null {
  if (!pred || !result) return null;
  if (pred.home === result.home && pred.away === result.away) return "exact";
  if (sign(pred.home - pred.away) === sign(result.home - result.away)) return "outcome";
  return "miss";
}

export function pointsFor(pred: Score | null | undefined, result: Score | null | undefined, cfg: ScoringConfig): number {
  const o = outcomeOf(pred, result);
  if (o === "exact") return cfg.exact;
  if (o === "outcome") return cfg.outcome;
  return 0;
}

/** Valida un pronóstico de goles: enteros 0–30. */
export function isValidScore(s: Partial<Score> | null | undefined): s is Score {
  if (!s) return false;
  const ok = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 30;
  return ok(s.home) && ok(s.away);
}

/** Valida una configuración de puntaje de grupo: enteros 0–100 y exacto ≥ ganador. */
export function validateScoring(cfg: ScoringConfig): string | null {
  const vals = [cfg.exact, cfg.outcome, cfg.champion, cfg.scorer];
  if (vals.some((v) => !Number.isInteger(v) || v < 0 || v > 100)) return "Usá números enteros entre 0 y 100.";
  if (cfg.exact < cfg.outcome) return "El resultado exacto tiene que valer al menos lo mismo que acertar el ganador.";
  return null;
}
