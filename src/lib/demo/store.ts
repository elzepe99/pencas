// Base en memoria para el modo demo (sin Supabase). Imita las reglas de la base:
// cierre por kickoff, recálculo de tablas, override manual. Se reinicia al reiniciar el server.
import { isPreliminaryPhase } from "@/lib/domain/lock";
import { computeStandings } from "@/lib/domain/standings";
import { generateInviteCode } from "@/lib/domain/invite";
import type { GlobalRole, GroupRole, MatchStatus, ScoringConfig, TournamentKind, TournamentSource, TournamentStatus } from "@/lib/domain/types";
import type { SyncStore } from "@/lib/sync/runner";
import type { PushStore } from "@/lib/push/runner";
import { predKey, sentKey } from "@/lib/push/plan";
import { shortNameFor } from "@/lib/sync/runner";
import { GROUPS, MATCHES, SPECIALS, TEAMS, TOURNAMENTS, USERS, demoPredictions } from "./dataset";
import { demoUuid } from "./ids";

export interface DProfile { id: string; name: string; email: string; username: string; role: GlobalRole; provider: string; theme: "light" | "dark"; notifyBeforeClose: boolean; notifyResults: boolean }
export interface DTournament {
  id: string; name: string; season: string; kind: TournamentKind; status: TournamentStatus; source: TournamentSource;
  apiLeagueId: number | null; apiSeason: number | null; hasChampion: boolean; hasScorer: boolean; startsAt: string | null;
  accent: string; autoSync: boolean; lastFixtureSyncAt: string | null; scorerSuggestions: string[];
}
export interface DPhase { id: string; tournamentId: string; name: string; order: number; apiRound: string | null }
export interface DTeam { id: string; name: string; short: string; logoUrl: string | null; c1: string; c2: string; apiId: number | null }
export interface DMatch {
  id: string; tournamentId: string; phaseId: string; homeTeamId: string | null; awayTeamId: string | null; placeholder: string | null;
  leg: "Ida" | "Vuelta" | null; kickoffAt: string | null; status: MatchStatus; home: number | null; away: number | null; elapsed: number | null;
  apiFixtureId: number | null; manualOverride: boolean; resultAt?: string | null;
}
export interface DGroup { id: string; tournamentId: string; name: string; prize: string | null; code: string; scoring: ScoringConfig; createdBy: string }
export interface DMembership { groupId: string; userId: string; role: GroupRole }
export interface DStanding { groupId: string; userId: string; points: number; exactHits: number; outcomeHits: number; rank: number; prevRank: number | null }
export interface DRun { tournamentId: string | null; kind: string; status: string; startedAt: string; changes: number; error: string | null }

export interface DemoDb {
  anchor: Date;
  profiles: DProfile[];
  tournaments: DTournament[];
  phases: DPhase[];
  teams: DTeam[];
  matches: DMatch[];
  predictions: { userId: string; matchId: string; home: number; away: number }[];
  specials: { userId: string; tournamentId: string; championTeamId: string | null; scorerName: string | null }[];
  results: { tournamentId: string; championTeamId: string | null; topScorers: string[]; candidates: { name: string; goals: number; assists: number; minutes: number }[] }[];
  groups: DGroup[];
  memberships: DMembership[];
  standings: DStanding[];
  runs: DRun[];
  audit: { actorId: string; entity: string; entityId: string; at: string }[];
  pushSubs: { userId: string; endpoint: string; p256dh: string; auth: string }[];
  notifLog: Set<string>;
}

function build(): DemoDb {
  const anchor = new Date();
  const at = (min: number) => new Date(anchor.getTime() + min * 60000).toISOString();
  const db: DemoDb = {
    anchor,
    profiles: USERS.map((u) => ({ id: demoUuid("user", u.key), name: u.name, email: u.email, username: u.username, role: u.role, provider: "email", theme: "light", notifyBeforeClose: true, notifyResults: true })),
    tournaments: TOURNAMENTS.map((t) => ({
      id: demoUuid("tournament", t.key), name: t.name, season: t.season, kind: t.kind, status: t.status, source: "api",
      apiLeagueId: t.apiLeagueId, apiSeason: t.apiSeason, hasChampion: t.hasChampion, hasScorer: t.hasScorer, startsAt: null,
      accent: t.accent, autoSync: true, lastFixtureSyncAt: anchor.toISOString(), scorerSuggestions: t.scorerSuggestions,
    })),
    phases: TOURNAMENTS.flatMap((t) => t.phases.map((p) => ({ id: demoUuid("phase", `${t.key}:${p.name}`), tournamentId: demoUuid("tournament", t.key), name: p.name, order: p.order, apiRound: p.apiRound }))),
    teams: TEAMS.map((t) => ({ id: demoUuid("team", t.key), name: t.name, short: t.short, logoUrl: null, c1: t.c1, c2: t.c2, apiId: t.apiId })),
    matches: MATCHES.map((m) => ({
      id: demoUuid("match", m.key), tournamentId: demoUuid("tournament", m.t), phaseId: demoUuid("phase", `${m.t}:${m.phase}`),
      homeTeamId: m.home ? demoUuid("team", m.home) : null, awayTeamId: m.away ? demoUuid("team", m.away) : null, placeholder: m.placeholder ?? null,
      leg: m.leg ?? null, kickoffAt: at(m.offsetMin), status: m.status, home: m.result?.[0] ?? null, away: m.result?.[1] ?? null,
      elapsed: m.status === "live" ? 63 : null, apiFixtureId: m.apiFixtureId, manualOverride: !!m.manual,
    })),
    predictions: demoPredictions().map((p) => ({ userId: demoUuid("user", p.user), matchId: demoUuid("match", p.match), home: p.home, away: p.away })),
    specials: SPECIALS.map((s) => ({ userId: demoUuid("user", s.user), tournamentId: demoUuid("tournament", s.t), championTeamId: demoUuid("team", s.champion), scorerName: s.scorer })),
    results: [],
    groups: GROUPS.map((g) => ({ id: demoUuid("group", g.key), tournamentId: demoUuid("tournament", g.t), name: g.name, prize: g.prize, code: g.code, scoring: g.scoring, createdBy: demoUuid("user", g.admin) })),
    memberships: GROUPS.flatMap((g) => g.members.map((u) => ({ groupId: demoUuid("group", g.key), userId: demoUuid("user", u), role: (u === g.admin ? "admin" : "player") as GroupRole }))),
    standings: [],
    runs: [],
    audit: [],
    pushSubs: [],
    notifLog: new Set(),
  };
  for (const t of db.tournaments) refreshStart(db, t.id);
  // Igual que el seed: primer cálculo con dos octavos pendientes, después terminan (genera movimiento).
  const late = ["o3", "o4"].map((k) => db.matches.find((m) => m.id === demoUuid("match", k))!);
  for (const m of late) m.status = "live";
  for (const g of db.groups) recalcGroup(db, g.id);
  for (const m of late) m.status = "finished";
  for (const t of db.tournaments) recalcTournament(db, t.id);
  return db;
}

/** Igual que el trigger matches_result_at. */
export function stampResult(m: DMatch, hadResult: boolean) {
  if (m.status !== "finished" || m.home == null) m.resultAt = null;
  else if (!hadResult) m.resultAt = new Date().toISOString();
}

export function refreshStart(db: DemoDb, tournamentId: string) {
  const previa = new Set(db.phases.filter((p) => isPreliminaryPhase(p.name)).map((p) => p.id));
  const ks = db.matches.filter((m) => m.tournamentId === tournamentId && !previa.has(m.phaseId) && m.kickoffAt && m.status !== "cancelled").map((m) => Date.parse(m.kickoffAt!));
  const t = db.tournaments.find((x) => x.id === tournamentId);
  if (t) t.startsAt = ks.length ? new Date(Math.min(...ks)).toISOString() : null;
}

export function recalcGroup(db: DemoDb, groupId: string) {
  const g = db.groups.find((x) => x.id === groupId);
  if (!g) return;
  const members = db.memberships.filter((m) => m.groupId === groupId).map((m) => ({ userId: m.userId, name: db.profiles.find((p) => p.id === m.userId)?.name ?? "" }));
  const ids = new Set(members.map((m) => m.userId));
  const matches = db.matches.filter((m) => m.tournamentId === g.tournamentId);
  const matchIds = new Set(matches.map((m) => m.id));
  const prev = db.standings.filter((s) => s.groupId === groupId);
  const tr = db.results.find((r) => r.tournamentId === g.tournamentId);
  const rows = computeStandings({
    members,
    matches: matches.map((m) => ({ id: m.id, status: m.status, result: m.home == null || m.away == null ? null : { home: m.home, away: m.away } })),
    predictions: db.predictions.filter((p) => ids.has(p.userId) && matchIds.has(p.matchId)),
    specials: db.specials.filter((s) => s.tournamentId === g.tournamentId),
    tournamentResult: tr ? { championTeamId: tr.championTeamId, topScorers: tr.topScorers } : null,
    scoring: g.scoring,
  });
  db.standings = db.standings.filter((s) => s.groupId !== groupId).concat(rows.map((r) => {
    const old = prev.find((p) => p.userId === r.userId);
    return {
      groupId, userId: r.userId, points: r.points, exactHits: r.exactHits, outcomeHits: r.outcomeHits, rank: r.rank,
      prevRank: old ? (old.rank !== r.rank ? old.rank : old.prevRank) : null,
    };
  }));
}

export function recalcTournament(db: DemoDb, tournamentId: string) {
  for (const g of db.groups.filter((x) => x.tournamentId === tournamentId)) recalcGroup(db, g.id);
}

export function newInviteCode(db: DemoDb): string {
  let code = generateInviteCode();
  while (db.groups.some((g) => g.code === code)) code = generateInviteCode();
  return code;
}

const g = globalThis as unknown as { __pencaDemo?: DemoDb };
export function demoDb(): DemoDb {
  if (!g.__pencaDemo) g.__pencaDemo = build();
  // Base creada por una versión anterior (recarga en caliente en dev)
  g.__pencaDemo.pushSubs ??= [];
  g.__pencaDemo.notifLog ??= new Set();
  return g.__pencaDemo;
}

/** SyncStore sobre la base demo (la sync en modo mock funciona igual que contra Supabase). */
export function createDemoSyncStore(db: DemoDb): SyncStore {
  return {
    async anchor() { return db.anchor; },
    async usageToday() { return 0; },
    async bumpUsage() { return 0; },
    async planState(requestedId) {
      return {
        tournaments: db.tournaments.filter((t) => t.status !== "finished" || t.id === requestedId).map((t) => ({ id: t.id, source: t.source, autoSync: t.autoSync, apiLeagueId: t.apiLeagueId, apiSeason: t.apiSeason, lastFixtureSyncAt: t.lastFixtureSyncAt })),
        matches: db.matches.filter((m) => m.status === "scheduled" || m.status === "live").map((m) => ({ tournamentId: m.tournamentId, apiFixtureId: m.apiFixtureId, kickoffAt: m.kickoffAt, status: m.status, manualOverride: m.manualOverride })),
      };
    },
    async ensureTeams(list) {
      const map = new Map<number, string>();
      for (const t of list) {
        let row = db.teams.find((x) => x.apiId === t.apiId);
        if (!row) { row = { id: crypto.randomUUID(), name: t.name, short: shortNameFor(t.name), logoUrl: t.logo, c1: "#1d2230", c2: "#ffffff", apiId: t.apiId }; db.teams.push(row); }
        map.set(t.apiId, row.id);
      }
      return map;
    },
    async ensurePhases(tournamentId, phases) {
      const map = new Map<string, string>();
      for (const p of phases) {
        let row = db.phases.find((x) => x.tournamentId === tournamentId && x.name === p.name);
        if (!row) { row = { id: crypto.randomUUID(), tournamentId, name: p.name, order: p.order, apiRound: p.apiRound }; db.phases.push(row); }
        map.set(p.name, row.id);
      }
      return map;
    },
    async matchesByFixtureIds(ids) {
      const set = new Set(ids);
      return db.matches.filter((m) => m.apiFixtureId != null && set.has(m.apiFixtureId)).map((m) => ({
        id: m.id, apiFixtureId: m.apiFixtureId!, manualOverride: m.manualOverride, status: m.status, kickoffAt: m.kickoffAt,
        homeGoals90: m.home, awayGoals90: m.away, homeTeamId: m.homeTeamId, awayTeamId: m.awayTeamId,
      }));
    },
    async knownMatches(tournamentId) {
      const name = (id: string | null) => db.teams.find((t) => t.id === id)?.name ?? null;
      return db.matches.filter((m) => m.tournamentId === tournamentId && m.apiFixtureId != null).map((m) => ({
        id: m.id, apiFixtureId: m.apiFixtureId!, manualOverride: m.manualOverride, status: m.status, kickoffAt: m.kickoffAt,
        home: m.home, away: m.away, homeName: name(m.homeTeamId), awayName: name(m.awayTeamId),
      }));
    },
    async updateMatch(id, patch) {
      const m = db.matches.find((x) => x.id === id);
      if (!m || m.manualOverride) return;
      const wasFinished = m.status === "finished";
      const hadResult = wasFinished && m.home != null;
      if (patch.status !== undefined) m.status = patch.status;
      if (patch.kickoff_at !== undefined) m.kickoffAt = patch.kickoff_at;
      if (patch.home_goals_90 !== undefined) m.home = patch.home_goals_90;
      if (patch.away_goals_90 !== undefined) m.away = patch.away_goals_90;
      if (patch.home_team_id !== undefined) m.homeTeamId = patch.home_team_id;
      if (patch.away_team_id !== undefined) m.awayTeamId = patch.away_team_id;
      if (patch.elapsed !== undefined) m.elapsed = patch.elapsed;
      if (patch.home_team_id || patch.away_team_id) m.placeholder = null;
      stampResult(m, hadResult);
      refreshStart(db, m.tournamentId);
      if (wasFinished || m.status === "finished") recalcTournament(db, m.tournamentId);
    },
    async insertMatches(rows) {
      for (const r of rows) db.matches.push({
        id: crypto.randomUUID(), tournamentId: r.tournamentId, phaseId: r.phaseId, homeTeamId: r.homeTeamId, awayTeamId: r.awayTeamId, placeholder: null,
        leg: r.leg, kickoffAt: r.kickoffAt, status: r.status, home: r.homeGoals90, away: r.awayGoals90, elapsed: null, apiFixtureId: r.apiFixtureId, manualOverride: false,
        resultAt: r.status === "finished" && r.homeGoals90 != null ? new Date().toISOString() : null,
      });
      for (const id of new Set(rows.map((r) => r.tournamentId))) refreshStart(db, id);
    },
    async markFixtureSynced(tournamentId, at, status) {
      const t = db.tournaments.find((x) => x.id === tournamentId);
      if (t) t.lastFixtureSyncAt = at.toISOString();
      if (t && status) t.status = status;
    },
    async logRun(run) {
      db.runs.unshift({ tournamentId: run.tournamentId, kind: run.kind, status: run.status, startedAt: run.startedAt.toISOString(), changes: run.changes, error: run.error ?? null });
    },
  };
}

/** PushStore sobre la base demo: con claves VAPID, el demo manda pushes de verdad. */
export function createDemoPushStore(db: DemoDb): PushStore {
  const teamName = (id: string | null) => (id ? db.teams.find((t) => t.id === id)?.name ?? null : null);
  return {
    async loadState({ from, to }) {
      const subscriptions = new Map<string, { endpoint: string; p256dh: string; auth: string }[]>();
      for (const s of db.pushSubs) subscriptions.set(s.userId, [...(subscriptions.get(s.userId) ?? []), { endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }]);
      const tournamentsByUser = new Map<string, Set<string>>();
      for (const m of db.memberships) {
        const tid = db.groups.find((g) => g.id === m.groupId)?.tournamentId;
        if (tid) tournamentsByUser.set(m.userId, (tournamentsByUser.get(m.userId) ?? new Set()).add(tid));
      }
      const matches = db.matches
        .filter((m) => m.kickoffAt && Date.parse(m.kickoffAt) >= from.getTime() && Date.parse(m.kickoffAt) <= to.getTime())
        .map((m) => ({ id: m.id, tournamentId: m.tournamentId, kickoffAt: m.kickoffAt, status: m.status, home: m.home, away: m.away, resultAt: m.resultAt ?? null, homeName: teamName(m.homeTeamId), awayName: teamName(m.awayTeamId) }));
      return {
        matches,
        users: db.profiles.filter((p) => subscriptions.has(p.id)).map((p) => ({ id: p.id, notifyBeforeClose: p.notifyBeforeClose, notifyResults: p.notifyResults })),
        tournamentsByUser,
        predictions: new Map(db.predictions.map((p) => [predKey(p.userId, p.matchId), { home: p.home, away: p.away }])),
        sent: new Set(db.notifLog),
        subscriptions,
      };
    },
    async markSent(marks) {
      for (const m of marks) db.notifLog.add(sentKey(m.userId, m.kind, m.matchId));
    },
    async removeSubscription(endpoint) {
      db.pushSubs = db.pushSubs.filter((s) => s.endpoint !== endpoint);
    },
  };
}
