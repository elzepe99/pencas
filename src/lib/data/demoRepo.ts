import "server-only";
import { cookies } from "next/headers";
import { isPredictionOpen, areSpecialsOpen, arePredictionsPublic, isAwaitingResult } from "@/lib/domain/lock";
import { can, canChangeRole } from "@/lib/domain/permissions";
import { parseInviteInput } from "@/lib/domain/invite";
import { resolveTopScorers } from "@/lib/domain/scorers";
import { isValidScore, validateScoring } from "@/lib/domain/scoring";
import { getDemoFootballApi, isOnDemand } from "@/lib/sync/client";
import { runSync } from "@/lib/sync/runner";
import { notifyIfConfigured } from "@/lib/push/webpush";
import { createDemoPushStore, createDemoSyncStore, demoDb, newInviteCode, recalcGroup, recalcTournament, refreshStart, stampResult, type DMatch, type DTeam, type DTournament } from "@/lib/demo/store";
import { demoUuid } from "@/lib/demo/ids";
import { RepoError, type Repo } from "./repo";
import { byKickoff } from "./mappers";
import type { GroupDetail, GroupSummary, Match, Me, Team, Tournament } from "./types";

export const DEMO_USER_COOKIE = "penca_demo_user";

export async function createDemoRepo(): Promise<Repo> {
  const db = demoDb();
  const store = await cookies();
  const uid = store.get(DEMO_USER_COOKIE)?.value ?? demoUuid("user", "leo");
  const profile = db.profiles.find((p) => p.id === uid) ?? db.profiles[0];

  const me: Me = {
    id: profile.id, name: profile.name, email: null, username: profile.username, role: profile.role, provider: "demo",
    theme: profile.theme, notifyBeforeClose: profile.notifyBeforeClose, notifyResults: profile.notifyResults, onboarded: true,
  };
  const actor = { id: me.id, role: me.role };
  const team = (id: string | null): Team | null => {
    const t: DTeam | undefined = id ? db.teams.find((x) => x.id === id) : undefined;
    return t ? { id: t.id, name: t.name, short: t.short, logoUrl: t.logoUrl, c1: t.c1, c2: t.c2 } : null;
  };
  const toT = (t: DTournament): Tournament => ({ ...t, scorerSuggestions: [...t.scorerSuggestions] });
  const toM = (m: DMatch): Match => ({
    id: m.id, tournamentId: m.tournamentId, phaseId: m.phaseId, home: team(m.homeTeamId), away: team(m.awayTeamId), placeholder: m.placeholder,
    leg: m.leg, kickoffAt: m.kickoffAt, status: m.status, result: m.home == null || m.away == null ? null : { home: m.home, away: m.away },
    elapsed: m.elapsed, manualOverride: m.manualOverride, apiFixtureId: m.apiFixtureId,
  });
  const roleIn = (groupId: string) => db.memberships.find((m) => m.groupId === groupId && m.userId === me.id)?.role ?? null;
  const requireAdmin = () => { if (me.role !== "admin") throw new RepoError("Solo para admins globales", "forbidden"); };
  const requireGroupAdmin = (groupId: string) => {
    if (!can(actor, "group.edit", { membershipRole: roleIn(groupId) })) throw new RepoError("Solo el admin del grupo puede hacer esto", "forbidden");
  };
  const summary = (groupId: string): GroupSummary => {
    const g = db.groups.find((x) => x.id === groupId)!;
    const rows = db.standings.filter((s) => s.groupId === groupId);
    const mine = rows.find((r) => r.userId === me.id);
    const lead = rows.find((r) => r.rank === 1);
    return {
      id: g.id, tournamentId: g.tournamentId, name: g.name, prize: g.prize, code: g.code, role: roleIn(groupId) ?? (me.role === "admin" ? "admin" : "player"),
      members: db.memberships.filter((m) => m.groupId === groupId).length, myRank: mine?.rank ?? null, prevRank: mine?.prevRank ?? null,
      myPoints: mine?.points ?? 0, leaderName: lead ? (lead.userId === me.id ? "Vos" : db.profiles.find((p) => p.id === lead.userId)?.name ?? null) : null,
      scoring: { ...g.scoring },
    };
  };
  const sharesGroup = (other: string, tournamentId: string) =>
    db.memberships.some((a) => a.userId === me.id && db.groups.find((g) => g.id === a.groupId)?.tournamentId === tournamentId &&
      db.memberships.some((b) => b.groupId === a.groupId && b.userId === other));

  const repo: Repo = {
    kind: "demo",
    async getMe() { return me; },
    async updateProfile(patch) {
      if (patch.name !== undefined) profile.name = patch.name.trim().slice(0, 40) || profile.name;
      if (patch.theme !== undefined) profile.theme = patch.theme;
      if (patch.notifyBeforeClose !== undefined) profile.notifyBeforeClose = patch.notifyBeforeClose;
      if (patch.notifyResults !== undefined) profile.notifyResults = patch.notifyResults;
    },
    async savePushSubscription(sub) {
      db.pushSubs = db.pushSubs.filter((s) => s.endpoint !== sub.endpoint);
      db.pushSubs.push({ userId: me.id, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth });
    },
    async deletePushSubscription(endpoint) {
      db.pushSubs = db.pushSubs.filter((s) => !(s.endpoint === endpoint && s.userId === me.id));
    },
    async myPushSubscriptions() {
      return db.pushSubs.filter((s) => s.userId === me.id).map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth }));
    },
    async listTournaments() { return db.tournaments.map(toT); },
    async getTournamentBundle(id) {
      const t = db.tournaments.find((x) => x.id === id);
      if (!t) return null;
      const matches = db.matches.filter((m) => m.tournamentId === id).map(toM).sort(byKickoff);
      const teams = new Map<string, Team>();
      for (const m of matches) for (const tm of [m.home, m.away]) if (tm) teams.set(tm.id, tm);
      return {
        tournament: toT(t),
        phases: db.phases.filter((p) => p.tournamentId === id).sort((a, b) => a.order - b.order).map((p) => ({ id: p.id, tournamentId: p.tournamentId, name: p.name, order: p.order })),
        matches, teams: [...teams.values()].sort((a, b) => a.name.localeCompare(b.name, "es")),
      };
    },
    async getMatch(id) {
      const m = db.matches.find((x) => x.id === id);
      if (!m) return null;
      return { match: toM(m), tournament: toT(db.tournaments.find((t) => t.id === m.tournamentId)!), phaseName: db.phases.find((p) => p.id === m.phaseId)?.name ?? "" };
    },
    async getMyPredictions(tournamentId) {
      const ids = new Set(db.matches.filter((m) => m.tournamentId === tournamentId).map((m) => m.id));
      return Object.fromEntries(db.predictions.filter((p) => p.userId === me.id && ids.has(p.matchId)).map((p) => [p.matchId, { home: p.home, away: p.away }]));
    },
    async savePredictions(items) {
      const out = { saved: [] as string[], closed: [] as string[], invalid: [] as string[] };
      const now = new Date();
      for (const it of items) {
        const m = db.matches.find((x) => x.id === it.matchId);
        if (!isValidScore({ home: it.home, away: it.away })) { out.invalid.push(it.matchId); continue; }
        if (!m || !isPredictionOpen({ kickoffAt: m.kickoffAt, status: m.status, homeTeamId: m.homeTeamId, awayTeamId: m.awayTeamId }, now)) { out.closed.push(it.matchId); continue; }
        const ex = db.predictions.find((p) => p.userId === me.id && p.matchId === it.matchId);
        if (ex) { ex.home = it.home; ex.away = it.away; } else db.predictions.push({ userId: me.id, matchId: it.matchId, home: it.home, away: it.away });
        out.saved.push(it.matchId);
      }
      return out;
    },
    async getMatchPredictions(matchId) {
      const m = db.matches.find((x) => x.id === matchId);
      if (!m) return [];
      const open = !arePredictionsPublic({ kickoffAt: m.kickoffAt, status: m.status }, new Date());
      return db.predictions
        .filter((p) => p.matchId === matchId && (p.userId === me.id || (!open && sharesGroup(p.userId, m.tournamentId))))
        .map((p) => ({ userId: p.userId, name: db.profiles.find((x) => x.id === p.userId)?.name ?? "—", home: p.home, away: p.away, isMe: p.userId === me.id }))
        .sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name, "es"));
    },
    async getMySpecial(tournamentId) {
      const s = db.specials.find((x) => x.userId === me.id && x.tournamentId === tournamentId);
      return s ? { championTeamId: s.championTeamId, scorerName: s.scorerName } : null;
    },
    async saveSpecial(tournamentId, championTeamId, scorerName) {
      const t = db.tournaments.find((x) => x.id === tournamentId);
      if (!t || !areSpecialsOpen(t.startsAt, new Date())) throw new RepoError("Campeón y goleador ya cerraron", "closed");
      const ex = db.specials.find((x) => x.userId === me.id && x.tournamentId === tournamentId);
      const scorer = scorerName?.trim() || null;
      if (ex) { ex.championTeamId = championTeamId; ex.scorerName = scorer; } else db.specials.push({ userId: me.id, tournamentId, championTeamId, scorerName: scorer });
    },
    async getTournamentResult(tournamentId) {
      const r = db.results.find((x) => x.tournamentId === tournamentId);
      return r ? { championTeamId: r.championTeamId, topScorers: [...r.topScorers], candidates: [...r.candidates] } : null;
    },
    async listMyGroups() {
      return db.memberships.filter((m) => m.userId === me.id).map((m) => summary(m.groupId));
    },
    async getGroup(id): Promise<GroupDetail | null> {
      if (!db.groups.some((g) => g.id === id)) return null;
      if (!roleIn(id) && me.role !== "admin") return null;
      const rows = db.standings.filter((s) => s.groupId === id).sort((a, b) => a.rank - b.rank);
      return {
        ...summary(id),
        standings: rows.map((r) => ({
          userId: r.userId, name: db.profiles.find((p) => p.id === r.userId)?.name ?? "—", points: r.points, exactHits: r.exactHits, outcomeHits: r.outcomeHits,
          rank: r.rank, prevRank: r.prevRank, role: db.memberships.find((m) => m.groupId === id && m.userId === r.userId)?.role ?? "player", isMe: r.userId === me.id,
        })),
      };
    },
    async createGroup(input) {
      const err = validateScoring(input.scoring);
      if (err) throw new RepoError(err, "invalid");
      const id = crypto.randomUUID();
      db.groups.push({ id, tournamentId: input.tournamentId, name: input.name.trim(), prize: input.prize?.trim() || null, code: newInviteCode(db), scoring: { ...input.scoring }, createdBy: me.id });
      db.memberships.push({ groupId: id, userId: me.id, role: "admin" });
      recalcGroup(db, id);
      return id;
    },
    async updateGroup(id, input) {
      requireGroupAdmin(id);
      const err = validateScoring(input.scoring);
      if (err) throw new RepoError(err, "invalid");
      const g = db.groups.find((x) => x.id === id)!;
      g.name = input.name.trim(); g.prize = input.prize?.trim() || null; g.scoring = { ...input.scoring };
      recalcGroup(db, id);
    },
    async deleteGroup(id) {
      requireGroupAdmin(id);
      db.groups = db.groups.filter((g) => g.id !== id);
      db.memberships = db.memberships.filter((m) => m.groupId !== id);
      db.standings = db.standings.filter((s) => s.groupId !== id);
    },
    async removeMember(groupId, userId) {
      if (userId !== me.id) requireGroupAdmin(groupId);
      const target = db.memberships.find((m) => m.groupId === groupId && m.userId === userId);
      if (target?.role === "admin" && !db.memberships.some((m) => m.groupId === groupId && m.role === "admin" && m.userId !== userId)) {
        throw new RepoError("El grupo tiene que tener al menos un admin", "forbidden");
      }
      db.memberships = db.memberships.filter((m) => !(m.groupId === groupId && m.userId === userId));
      recalcGroup(db, groupId);
    },
    async regenerateCode(groupId) {
      requireGroupAdmin(groupId);
      const g = db.groups.find((x) => x.id === groupId)!;
      g.code = newInviteCode(db);
      return g.code;
    },
    async joinGroup(code) {
      const c = parseInviteInput(code);
      const g = c ? db.groups.find((x) => x.code === c) : undefined;
      if (!g) throw new RepoError("No encontramos un grupo con ese código", "not_found");
      if (!roleIn(g.id)) db.memberships.push({ groupId: g.id, userId: me.id, role: "player" });
      recalcGroup(db, g.id);
      return g.id;
    },
    async previewInvite(code) {
      const c = parseInviteInput(code);
      const g = c ? db.groups.find((x) => x.code === c) : undefined;
      if (!g) return null;
      const t = db.tournaments.find((x) => x.id === g.tournamentId)!;
      return { groupId: g.id, groupName: g.name, tournamentName: t.name, season: t.season, members: db.memberships.filter((m) => m.groupId === g.id).length };
    },

    async adminOverview() {
      requireAdmin();
      const now = new Date();
      return {
        tournaments: db.tournaments.map((t) => {
          const ms = db.matches.filter((m) => m.tournamentId === t.id);
          const runs = db.runs.filter((r) => r.tournamentId === t.id);
          let streak = 0;
          for (const r of runs) { if (r.status === "error") streak++; else break; }
          return {
            ...toT(t), matchCount: ms.length,
            pendingResults: ms.filter((m) => isAwaitingResult({ kickoffAt: m.kickoffAt, status: m.status, hasResult: m.home != null }, now)).length,
            overrides: ms.filter((m) => m.manualOverride).length,
            groupCount: db.groups.filter((g) => g.tournamentId === t.id).length,
            lastRun: runs[0] ? { kind: runs[0].kind, status: runs[0].status, startedAt: runs[0].startedAt, changes: runs[0].changes, error: runs[0].error } : null,
            failingStreak: streak,
          };
        }),
        usersCount: db.profiles.length, adminsCount: db.profiles.filter((p) => p.role === "admin").length,
        apiUsageToday: 0, apiDailyLimit: 90, apiMode: getDemoFootballApi(db.anchor).mode,
        recentRuns: db.runs.slice(0, 8).map((r) => ({ kind: r.kind, status: r.status, startedAt: r.startedAt, changes: r.changes, error: r.error, tournamentName: db.tournaments.find((t) => t.id === r.tournamentId)?.name ?? null })),
      };
    },
    async createTournament(input) {
      requireAdmin();
      const id = crypto.randomUUID();
      db.tournaments.push({
        id, name: input.name.trim(), season: input.season.trim(), kind: input.kind, status: "upcoming", source: input.source,
        apiLeagueId: input.source === "api" ? input.apiLeagueId : null, apiSeason: input.source === "api" ? input.apiSeason : null,
        hasChampion: input.hasChampion, hasScorer: input.hasScorer, startsAt: null, accent: input.accent, autoSync: !isOnDemand(getDemoFootballApi(db.anchor).mode), lastFixtureSyncAt: null, scorerSuggestions: [],
      });
      return id;
    },
    async updateTournament(id, patch) {
      requireAdmin();
      const t = db.tournaments.find((x) => x.id === id);
      if (t) Object.assign(t, patch);
    },
    async deleteTournament(id) {
      requireAdmin();
      if (db.groups.some((g) => g.tournamentId === id)) throw new RepoError("No se puede borrar: hay grupos jugando este torneo", "invalid");
      const gone = new Set(db.matches.filter((m) => m.tournamentId === id).map((m) => m.id));
      db.predictions = db.predictions.filter((p) => !gone.has(p.matchId));
      db.specials = db.specials.filter((s) => s.tournamentId !== id);
      db.results = db.results.filter((r) => r.tournamentId !== id);
      db.matches = db.matches.filter((m) => m.tournamentId !== id);
      db.phases = db.phases.filter((p) => p.tournamentId !== id);
      db.runs = db.runs.filter((r) => r.tournamentId !== id);
      db.tournaments = db.tournaments.filter((t) => t.id !== id);
    },
    async addPhase(tournamentId, name) {
      requireAdmin();
      const max = Math.max(0, ...db.phases.filter((p) => p.tournamentId === tournamentId).map((p) => p.order));
      if (!db.phases.some((p) => p.tournamentId === tournamentId && p.name === name.trim())) db.phases.push({ id: crypto.randomUUID(), tournamentId, name: name.trim(), order: max + 10, apiRound: null });
    },
    async editMatch(id, e) {
      requireAdmin();
      const m = db.matches.find((x) => x.id === id);
      if (!m) throw new RepoError("No existe el partido", "not_found");
      const hadResult = m.status === "finished" && m.home != null;
      m.status = e.status; m.home = e.homeGoals; m.away = e.awayGoals; m.manualOverride = e.manualOverride; m.elapsed = null;
      if (e.kickoffAt !== undefined) m.kickoffAt = e.kickoffAt;
      stampResult(m, hadResult);
      db.audit.unshift({ actorId: me.id, entity: "matches", entityId: id, at: new Date().toISOString() });
      refreshStart(db, m.tournamentId);
      recalcTournament(db, m.tournamentId);
    },
    async addMatch(input) {
      requireAdmin();
      await repo.addPhase(input.tournamentId, input.phaseName);
      const phase = db.phases.find((p) => p.tournamentId === input.tournamentId && p.name === input.phaseName.trim())!;
      db.matches.push({
        id: crypto.randomUUID(), tournamentId: input.tournamentId, phaseId: phase.id, homeTeamId: input.homeTeamId, awayTeamId: input.awayTeamId,
        placeholder: input.placeholder, leg: input.leg, kickoffAt: input.kickoffAt, status: "scheduled", home: null, away: null, elapsed: null, apiFixtureId: null, manualOverride: true,
      });
      refreshStart(db, input.tournamentId);
    },
    async listTeams() { return db.teams.map((t) => team(t.id)!).sort((a, b) => a.name.localeCompare(b.name, "es")); },
    async saveTournamentResult(tournamentId, result) {
      requireAdmin();
      const candidates = result.candidates.filter((c) => c.name.trim());
      db.results = db.results.filter((r) => r.tournamentId !== tournamentId).concat({ tournamentId, championTeamId: result.championTeamId, candidates, topScorers: resolveTopScorers(candidates) });
      recalcTournament(db, tournamentId);
    },
    async listUsers() {
      requireAdmin();
      return db.profiles.map((p) => ({ id: p.id, name: p.name, email: p.email, username: p.username, role: p.role, provider: "usuario", groupsAdmin: db.memberships.filter((m) => m.userId === p.id && m.role === "admin").length }));
    },
    async setUserRole(userId, role) {
      if (!canChangeRole(actor, userId)) throw new RepoError("No podés cambiar este rol", "forbidden");
      const p = db.profiles.find((x) => x.id === userId);
      if (p) p.role = role;
    },
    async resetPassword(_userId, newPassword) {
      requireAdmin();
      if (newPassword.length < 8) throw new RepoError("Usá al menos 8 caracteres", "invalid");
    },
    async runSync(force) {
      requireAdmin();
      const api = getDemoFootballApi(db.anchor);
      const summary = await runSync({ store: createDemoSyncStore(db), api, dailyLimit: 90, force: force ?? (isOnDemand(api.mode) ? {} : undefined) });
      summary.notifications = await notifyIfConfigured(createDemoPushStore(db));
      return summary;
    },
    async searchLeagues(q) {
      requireAdmin();
      const list = await getDemoFootballApi(db.anchor).searchLeagues(q);
      return list.map((l) => ({ id: l.league.id, name: l.league.name, country: l.country.name, seasons: l.seasons.map((s) => ({ year: s.year, current: s.current })).sort((a, b) => b.year - a.year) }));
    },
  };
  return repo;
}
