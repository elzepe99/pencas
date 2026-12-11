import type { MatchStatus, TournamentStatus } from "@/lib/domain/types";
import type { ApiFixture } from "./types";

const LIVE = new Set(["1H", "HT", "2H", "ET", "BT", "P", "SUSP", "INT", "LIVE"]);
const EXTRA = new Set(["ET", "BT", "P"]);
const FINISHED = new Set(["FT", "AET", "PEN"]);

/** Estado de API-Football → estado interno. */
export function mapApiStatus(short: string): MatchStatus {
  if (short === "TBD" || short === "NS") return "scheduled";
  if (LIVE.has(short)) return "live";
  if (FINISHED.has(short)) return "finished";
  if (short === "PST") return "postponed";
  // CANC, ABD, AWD, WO: no se puntúan automáticamente; el admin puede cargarlo a mano.
  return "cancelled";
}

/**
 * Goles a los 90'. Terminado (FT/AET/PEN) o en alargue: score.fulltime (nunca extratime ni penales).
 * En juego dentro de los 90': goals (marcador actual).
 */
export function goalsAt90(f: ApiFixture): { home: number | null; away: number | null } {
  const short = f.fixture.status.short;
  if (FINISHED.has(short) || EXTRA.has(short)) {
    return { home: f.score.fulltime.home ?? null, away: f.score.fulltime.away ?? null };
  }
  if (LIVE.has(short)) return { home: f.goals.home ?? 0, away: f.goals.away ?? 0 };
  return { home: null, away: null };
}

export interface MappedFixture {
  apiFixtureId: number;
  apiRound: string;
  /** ISO UTC. Null = hora sin confirmar: no se puede pronosticar hasta que esté. */
  kickoffAt: string | null;
  /** Fecha aproximada que dio la fuente, para ordenar. */
  date: string;
  status: MatchStatus;
  homeGoals90: number | null;
  awayGoals90: number | null;
  homeApiTeamId: number | null;
  awayApiTeamId: number | null;
  elapsed: number | null;
}

export function mapApiFixture(f: ApiFixture): MappedFixture {
  const g = goalsAt90(f);
  const status = mapApiStatus(f.fixture.status.short);
  const date = new Date(f.fixture.date).toISOString();
  return {
    apiFixtureId: f.fixture.id,
    apiRound: f.league.round,
    kickoffAt: f.fixture.timeTbc && status === "scheduled" ? null : date,
    date,
    status,
    homeGoals90: g.home,
    awayGoals90: g.away,
    homeApiTeamId: f.teams.home?.id ?? null,
    awayApiTeamId: f.teams.away?.id ?? null,
    elapsed: f.fixture.status.elapsed ?? null,
  };
}

/** Nombre de fase en español a partir del "round" de la API. */
export function phaseNameFromRound(round: string): string {
  const r = round.trim();
  let m: RegExpMatchArray | null;
  if ((m = r.match(/^Group Stage\s*-\s*\d+$/i)) || /^Group [A-H]/i.test(r)) return "Fase de grupos";
  if ((m = r.match(/^(\d)(?:st|nd|rd|th) Round$/i))) return `Fase previa ${m[1]}`;
  if (/play-?offs?/i.test(r)) return "Playoffs";
  if (/^Round of 32$/i.test(r)) return "Dieciseisavos";
  if (/^Round of 16$/i.test(r)) return "Octavos";
  if (/^Quarter-?finals?$/i.test(r)) return "Cuartos";
  if (/^Semi-?finals?$/i.test(r)) return "Semis";
  if (/^Final$/i.test(r)) return "Final";
  if ((m = r.match(/^Regular Season\s*-\s*(\d+)$/i))) return `Fecha ${m[1]}`;
  if ((m = r.match(/^(Apertura|Intermedio|Clausura)\s*-\s*(\d+)$/i))) return `${cap(m[1])} · Fecha ${m[2]}`;
  return r;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** Orden sugerido de fases (para mostrar en pestañas). */
export function phaseOrder(name: string): number {
  const fixed: Record<string, number> = {
    "Fase previa 1": 1, "Fase previa 2": 2, "Fase previa 3": 3, "Fase de grupos": 10, Playoffs: 20,
    Dieciseisavos: 25, Octavos: 30, Cuartos: 40, Semis: 50, Final: 60,
    "Final del Intermedio": 290, "Semifinal del campeonato": 400, "Final del campeonato": 410,
  };
  if (name in fixed) return fixed[name];
  const m = name.match(/(Apertura|Intermedio|Clausura)?(?: · )?Fecha (\d+)/);
  if (m) {
    const block = m[1] === "Intermedio" ? 100 : m[1] === "Clausura" ? 200 : 0;
    return 100 + block + Number(m[2]);
  }
  return 999;
}

/**
 * En eliminatorias la API no dice ida/vuelta: el primer partido de un mismo cruce es la ida.
 * Devuelve apiFixtureId → "Ida" | "Vuelta" (solo para cruces con dos partidos).
 */
export function inferLegs(fixtures: Pick<MappedFixture, "apiFixtureId" | "apiRound" | "date" | "homeApiTeamId" | "awayApiTeamId">[]): Map<number, "Ida" | "Vuelta"> {
  const out = new Map<number, "Ida" | "Vuelta">();
  const ties = new Map<string, typeof fixtures>();
  for (const f of fixtures) {
    if (!f.homeApiTeamId || !f.awayApiTeamId) continue;
    const pair = [f.homeApiTeamId, f.awayApiTeamId].sort((a, b) => a - b).join("-");
    const key = `${phaseNameFromRound(f.apiRound)}|${pair}`;
    ties.set(key, [...(ties.get(key) ?? []), f]);
  }
  for (const list of ties.values()) {
    if (list.length !== 2) continue;
    const [a, b] = [...list].sort((x, y) => Date.parse(x.date) - Date.parse(y.date));
    out.set(a.apiFixtureId, "Ida");
    out.set(b.apiFixtureId, "Vuelta");
  }
  return out;
}

/** Estado del torneo según su fixture. "Terminado" recién cuando se jugó la final: antes pueden faltar cruces por publicar. */
export function tournamentStatusFrom(fixtures: Pick<MappedFixture, "apiRound" | "status">[]): TournamentStatus {
  const finals = fixtures.filter((f) => ["Final", "Final del campeonato"].includes(phaseNameFromRound(f.apiRound)));
  if (finals.length && finals.every((f) => f.status === "finished")) return "finished";
  return fixtures.some((f) => f.status === "live" || f.status === "finished") ? "live" : "upcoming";
}

// ─── Merge con lo que ya hay en la base ──────────────────────────────────

export interface StoredMatch {
  id: string;
  manualOverride: boolean;
  status: MatchStatus;
  kickoffAt: string | null;
  homeGoals90: number | null;
  awayGoals90: number | null;
  homeTeamId: string | null;
  awayTeamId: string | null;
}

export interface MatchPatch {
  status?: MatchStatus;
  kickoff_at?: string | null;
  home_goals_90?: number | null;
  away_goals_90?: number | null;
  home_team_id?: string | null;
  away_team_id?: string | null;
}

export type MergeResult =
  | { kind: "skip"; reason: "manual_override" | "unchanged" | "source_behind" }
  | { kind: "update"; patch: MatchPatch; resultChanged: boolean };

// Cuánto avanzó un partido. Postergado y suspendido van aparte: no son atraso.
const PROGRESS: Partial<Record<MatchStatus, number>> = { scheduled: 0, live: 1, finished: 2 };

/**
 * Decide qué actualizar de un partido existente. Si el admin marcó "no pisar con la API"
 * (manual_override), la sync no toca nada de ese partido.
 * Si la fuente va atrasada (dice "por jugar" o "en vivo" de un partido que acá ya empezó o terminó,
 * por ejemplo con el resultado cargado a mano), no lo hace retroceder: quedan el estado y los goles.
 * Si además cambió el horario, es una reprogramación y manda la fuente.
 */
export function mergeMatch(
  stored: StoredMatch,
  incoming: MappedFixture,
  teamIdByApiId: (apiId: number | null) => string | null,
): MergeResult {
  if (stored.manualOverride) return { kind: "skip", reason: "manual_override" };
  const ms = (d: string | null) => (d ? Date.parse(d) : null);
  const rescheduled = ms(stored.kickoffAt) !== ms(incoming.kickoffAt);
  const behind = !rescheduled && (PROGRESS[incoming.status] ?? Infinity) < (PROGRESS[stored.status] ?? -Infinity);
  const src = behind ? { ...incoming, status: stored.status, homeGoals90: stored.homeGoals90, awayGoals90: stored.awayGoals90 } : incoming;
  const patch: MatchPatch = {};
  if (src.status !== stored.status) patch.status = src.status;
  if (rescheduled) patch.kickoff_at = incoming.kickoffAt;
  if (src.homeGoals90 !== stored.homeGoals90) patch.home_goals_90 = src.homeGoals90;
  if (src.awayGoals90 !== stored.awayGoals90) patch.away_goals_90 = src.awayGoals90;
  const home = teamIdByApiId(incoming.homeApiTeamId);
  const away = teamIdByApiId(incoming.awayApiTeamId);
  if (home && home !== stored.homeTeamId) patch.home_team_id = home;
  if (away && away !== stored.awayTeamId) patch.away_team_id = away;
  if (Object.keys(patch).length === 0) return { kind: "skip", reason: behind ? "source_behind" : "unchanged" };
  const resultChanged =
    "home_goals_90" in patch || "away_goals_90" in patch || (patch.status !== undefined && (patch.status === "finished" || stored.status === "finished"));
  return { kind: "update", patch, resultChanged };
}
