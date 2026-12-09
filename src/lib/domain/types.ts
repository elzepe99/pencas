// Tipos de dominio compartidos por la app, la sync y los tests.

export type MatchStatus = "scheduled" | "live" | "finished" | "postponed" | "cancelled";
export type TournamentStatus = "upcoming" | "live" | "finished";
export type TournamentSource = "api" | "manual";
export type GlobalRole = "player" | "admin";
export type GroupRole = "admin" | "player";

/** Goles a los 90'. */
export interface Score {
  home: number;
  away: number;
}

export interface ScoringConfig {
  exact: number;
  outcome: number;
  champion: number;
  scorer: number;
}

export const DEFAULT_SCORING: ScoringConfig = { exact: 3, outcome: 1, champion: 10, scorer: 5 };

export type Outcome = "exact" | "outcome" | "miss";
export type TournamentKind = "club" | "national";
