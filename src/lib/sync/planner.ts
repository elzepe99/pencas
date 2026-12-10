import type { MatchStatus, TournamentSource } from "@/lib/domain/types";

export const FIXTURE_REFRESH_MS = 2 * 60 * 60 * 1000; // cada 2 h
export const LIVE_LEAD_MS = 10 * 60 * 1000; // desde 10 min antes del kickoff
export const LIVE_TAIL_MS = 3 * 60 * 60 * 1000; // hasta 3 h después (alargue, demoras)
export const MAX_IDS_PER_REQUEST = 20; // límite de fixtures?ids=

export interface PlanTournament {
  id: string;
  source: TournamentSource;
  autoSync: boolean;
  apiLeagueId: number | null;
  apiSeason: number | null;
  lastFixtureSyncAt: string | null;
}

export interface PlanMatch {
  tournamentId: string;
  apiFixtureId: number | null;
  kickoffAt: string | null;
  status: MatchStatus;
  manualOverride: boolean;
}

export type PlannedRequest =
  | { kind: "fixtures"; tournamentId: string; league: number; season: number }
  | { kind: "live"; fixtureIds: number[] };

export interface Plan {
  requests: PlannedRequest[];
  skipped: { reason: "budget" | "not_due"; detail: string }[];
}

export function isInLiveWindow(m: PlanMatch, now: Date): boolean {
  if (!m.apiFixtureId || !m.kickoffAt || m.manualOverride) return false;
  if (m.status === "finished" || m.status === "cancelled" || m.status === "postponed") return false;
  const k = Date.parse(m.kickoffAt);
  const t = now.getTime();
  return t >= k - LIVE_LEAD_MS && t <= k + LIVE_TAIL_MS;
}

export function remainingBudget(usedToday: number, dailyLimit: number): number {
  return Math.max(0, dailyLimit - usedToday);
}

/**
 * Qué pedirle a la API en esta corrida (pensado para un cron cada 5 min):
 * 1) Un solo request con todos los partidos en ventana de vivo, de todos los torneos.
 * 2) Refresco de fixture cada 2 h por torneo que no tenga partidos en vivo.
 * Nunca pasa del tope diario (default 90 de los 100 del plan gratis).
 */
export function planSync(args: {
  now: Date;
  tournaments: PlanTournament[];
  matches: PlanMatch[];
  usedToday: number;
  dailyLimit: number;
  /** Pedido del admin: un torneo, o todos si no se indica cuál. */
  force?: { tournamentId?: string };
}): Plan {
  const { now, tournaments, matches } = args;
  let budget = remainingBudget(args.usedToday, args.dailyLimit);
  const plan: Plan = { requests: [], skipped: [] };
  const apiTournaments = tournaments.filter((t) => t.source === "api" && t.apiLeagueId && t.apiSeason);
  const autoIds = new Set(apiTournaments.filter((t) => t.autoSync).map((t) => t.id));

  const live = matches.filter((m) => autoIds.has(m.tournamentId) && isInLiveWindow(m, now));
  const liveTournaments = new Set(live.map((m) => m.tournamentId));
  const ids = [...new Set(live.map((m) => m.apiFixtureId!))];
  for (let i = 0; i < ids.length; i += MAX_IDS_PER_REQUEST) {
    if (budget <= 0) { plan.skipped.push({ reason: "budget", detail: "vivo" }); break; }
    plan.requests.push({ kind: "live", fixtureIds: ids.slice(i, i + MAX_IDS_PER_REQUEST) });
    budget--;
  }

  for (const t of apiTournaments) {
    const forced = !!args.force && (!args.force.tournamentId || args.force.tournamentId === t.id);
    if (!forced) {
      if (!t.autoSync) continue;
      if (liveTournaments.has(t.id)) { plan.skipped.push({ reason: "not_due", detail: `${t.id}: hay partidos en vivo` }); continue; }
      const due = !t.lastFixtureSyncAt || now.getTime() - Date.parse(t.lastFixtureSyncAt) >= FIXTURE_REFRESH_MS;
      if (!due) { plan.skipped.push({ reason: "not_due", detail: `${t.id}: fixture al día` }); continue; }
    }
    if (budget <= 0) { plan.skipped.push({ reason: "budget", detail: `${t.id}: fixture` }); continue; }
    plan.requests.push({ kind: "fixtures", tournamentId: t.id, league: t.apiLeagueId!, season: t.apiSeason! });
    budget--;
  }
  return plan;
}
