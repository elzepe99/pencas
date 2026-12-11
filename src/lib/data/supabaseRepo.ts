import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveTopScorers } from "@/lib/domain/scorers";
import { validateScoring } from "@/lib/domain/scoring";
import { getFootballApi, footballMode, isOnDemand } from "@/lib/sync/client";
import { runSync } from "@/lib/sync/runner";
import { createSupabaseSyncStore } from "@/lib/sync/supabaseStore";
import { createSupabasePushStore } from "@/lib/push/supabaseStore";
import { notifyIfConfigured } from "@/lib/push/webpush";
import { apiDailyLimit } from "@/lib/env";
import { isAwaitingResult } from "@/lib/domain/lock";
import { createSupabaseAdmin, createSupabaseServer } from "@/lib/supabase/server";
import { MATCH_COLS, TEAM_COLS, TOURNAMENT_COLS, byKickoff, toMatch, toTeam, toTournament } from "./mappers";
import { RepoError, type Repo } from "./repo";
import type { AdminOverview, GroupDetail, GroupSummary, Me, StandingRowView, Team } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
const PROFILE_COLS = "id, name, username, role, auth_provider, theme, notify_before_close, notify_results, onboarded";

function must<T>(r: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (r.error) {
    const code = r.error.code === "42501" ? "forbidden" : r.error.code === "P0002" ? "not_found" : "unknown";
    throw new RepoError(r.error.message, code);
  }
  return r.data as T;
}

export async function createSupabaseRepo(): Promise<Repo> {
  const db: SupabaseClient = await createSupabaseServer();
  let meCache: Promise<Me | null> | undefined;

  // Se guarda la promesa: los layouts y la página lo piden a la vez y alcanza con una consulta.
  const me = () => (meCache ??= loadMe());
  async function loadMe(): Promise<Me | null> {
    const claims = (await db.auth.getClaims()).data?.claims;
    if (!claims) return null;
    const p = (await db.from("profiles").select(PROFILE_COLS).eq("id", claims.sub).maybeSingle()).data as any;
    if (!p) return null;
    return {
      id: p.id, name: p.name, email: claims.email || null, username: p.username, role: p.role, provider: p.auth_provider,
      theme: p.theme, notifyBeforeClose: p.notify_before_close, notifyResults: p.notify_results, onboarded: p.onboarded,
    };
  }
  async function requireMe() {
    const m = await me();
    if (!m) throw new RepoError("Necesitás iniciar sesión", "forbidden");
    return m;
  }
  async function requireAdmin() {
    const m = await requireMe();
    if (m.role !== "admin") throw new RepoError("Solo para admins globales", "forbidden");
    return m;
  }
  async function names(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows = must(await db.from("profiles").select("id, name").in("id", ids)) as { id: string; name: string }[];
    return new Map(rows.map((r) => [r.id, r.name]));
  }
  const groupToSummary = (g: any, role: any, rows: any[], meId: string): GroupSummary => {
    const mine = rows.find((r) => r.user_id === meId);
    return {
      id: g.id, tournamentId: g.tournament_id, name: g.name, prize: g.prize_description, code: g.invite_code, role,
      members: rows.length, myRank: mine?.rank ?? null, prevRank: mine?.prev_rank ?? null, myPoints: mine?.points ?? 0, leaderName: null,
      scoring: { exact: g.pts_exact, outcome: g.pts_outcome, champion: g.pts_champion, scorer: g.pts_scorer },
    };
  };

  const repo: Repo = {
    kind: "supabase",
    getMe: me,
    async updateProfile(patch) {
      const m = await requireMe();
      const row: Record<string, unknown> = {};
      if (patch.name !== undefined) row.name = patch.name.trim().slice(0, 40);
      if (patch.theme !== undefined) row.theme = patch.theme;
      if (patch.notifyBeforeClose !== undefined) row.notify_before_close = patch.notifyBeforeClose;
      if (patch.notifyResults !== undefined) row.notify_results = patch.notifyResults;
      if (patch.onboarded !== undefined) row.onboarded = patch.onboarded;
      must(await db.from("profiles").update(row).eq("id", m.id));
      meCache = undefined;
    },
    async savePushSubscription(sub) {
      await requireMe();
      must(await db.rpc("save_push_subscription", { p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_user_agent: sub.userAgent }));
    },
    async deletePushSubscription(endpoint) {
      const m = await requireMe();
      must(await db.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", m.id));
    },
    async myPushSubscriptions() {
      const m = await requireMe();
      return must(await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", m.id)) as { endpoint: string; p256dh: string; auth: string }[];
    },

    async listTournaments() {
      const rows = must(await db.from("tournaments").select(TOURNAMENT_COLS).order("status").order("name")) as any[];
      return rows.map(toTournament);
    },
    async getTournamentBundle(id) {
      const [{ data: t }, phases, matches] = await Promise.all([
        db.from("tournaments").select(TOURNAMENT_COLS).eq("id", id).maybeSingle(),
        db.from("phases").select("id, tournament_id, name, sort_order").eq("tournament_id", id).order("sort_order"),
        db.from("matches").select(MATCH_COLS).eq("tournament_id", id).order("kickoff_at", { nullsFirst: false }),
      ]);
      if (!t) return null;
      const ms = (must(matches) as any[]).map(toMatch).sort(byKickoff);
      const teams = new Map<string, Team>();
      for (const m of ms) for (const tm of [m.home, m.away]) if (tm) teams.set(tm.id, tm);
      return {
        tournament: toTournament(t),
        phases: (must(phases) as any[]).map((p) => ({ id: p.id, tournamentId: p.tournament_id, name: p.name, order: p.sort_order })),
        matches: ms,
        teams: [...teams.values()].sort((a, b) => a.name.localeCompare(b.name, "es")),
      };
    },
    async getMatch(id) {
      const r = (await db.from("matches").select(`${MATCH_COLS}, phase:phases(name), tournament:tournaments(${TOURNAMENT_COLS})`).eq("id", id).maybeSingle()).data as any;
      if (!r) return null;
      return { match: toMatch(r), tournament: toTournament(r.tournament), phaseName: r.phase?.name ?? "" };
    },
    async getMyPredictions(tournamentId) {
      const m = await me();
      if (!m) return {};
      const rows = must(await db.from("predictions").select("match_id, home_goals, away_goals, matches!inner(tournament_id)").eq("user_id", m.id).eq("matches.tournament_id", tournamentId)) as any[];
      return Object.fromEntries(rows.map((r) => [r.match_id, { home: r.home_goals, away: r.away_goals }]));
    },
    async savePredictions(items) {
      await requireMe();
      const rows = must(await db.rpc("save_predictions", { p_items: items.map((i) => ({ match_id: i.matchId, home: i.home, away: i.away })) })) as { match_id: string; status: string }[];
      const pick = (s: string) => rows.filter((r) => r.status === s).map((r) => r.match_id);
      return { saved: pick("saved"), closed: pick("closed"), invalid: pick("invalid") };
    },
    async getMatchPredictions(matchId) {
      const m = await requireMe();
      const rows = must(await db.from("predictions").select("user_id, home_goals, away_goals").eq("match_id", matchId)) as any[];
      const n = await names(rows.map((r) => r.user_id));
      return rows
        .map((r) => ({ userId: r.user_id, name: n.get(r.user_id) ?? "—", home: r.home_goals, away: r.away_goals, isMe: r.user_id === m.id }))
        .sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name, "es"));
    },
    async getMySpecial(tournamentId) {
      const m = await me();
      if (!m) return null;
      const r = (await db.from("special_predictions").select("champion_team_id, scorer_name").eq("user_id", m.id).eq("tournament_id", tournamentId).maybeSingle()).data as any;
      return r ? { championTeamId: r.champion_team_id, scorerName: r.scorer_name } : null;
    },
    async saveSpecial(tournamentId, championTeamId, scorerName) {
      await requireMe();
      must(await db.rpc("save_special", { p_tournament: tournamentId, p_champion: championTeamId, p_scorer: scorerName ?? "" }));
    },
    async getTournamentResult(tournamentId) {
      const r = (await db.from("tournament_results").select("champion_team_id, top_scorer_names, scorer_candidates").eq("tournament_id", tournamentId).maybeSingle()).data as any;
      return r ? { championTeamId: r.champion_team_id, topScorers: r.top_scorer_names ?? [], candidates: r.scorer_candidates ?? [] } : null;
    },

    async listMyGroups() {
      const m = await me();
      if (!m) return [];
      const mems = must(await db.from("memberships")
        .select("role, group:groups(*, members:memberships(profile:profiles(name), standing:group_standings(user_id, points, rank, prev_rank)))")
        .eq("user_id", m.id)) as any[];
      return mems.map((x) => {
        // Uno a uno: PostgREST devuelve la fila de la tabla como objeto.
        const rows = (x.group.members as any[]).filter((r) => r.standing).map((r) => ({ ...r.standing, name: r.profile?.name ?? null }));
        const s = groupToSummary(x.group, x.role, rows, m.id);
        const lead = rows.find((r) => r.rank === 1);
        s.leaderName = lead ? (lead.user_id === m.id ? "Vos" : lead.name) : null;
        return s;
      });
    },
    async getGroup(id): Promise<GroupDetail | null> {
      const m = await requireMe();
      const [{ data: g }, mems, st] = await Promise.all([
        db.from("groups").select("*").eq("id", id).maybeSingle(),
        db.from("memberships").select("user_id, role, profile:profiles(name)").eq("group_id", id),
        db.from("group_standings").select("user_id, points, exact_hits, outcome_hits, rank, prev_rank").eq("group_id", id).order("rank"),
      ]);
      if (!g) return null;
      const memRows = must(mems) as any[];
      const stRows = must(st) as any[];
      const n = new Map<string, string>(memRows.map((r) => [r.user_id, r.profile?.name ?? "—"]));
      const roleOf = new Map(memRows.map((r) => [r.user_id, r.role]));
      const myRole = (roleOf.get(m.id) as any) ?? (m.role === "admin" ? "admin" : "player");
      const s = groupToSummary(g, myRole, stRows, m.id);
      const standings: StandingRowView[] = stRows.map((r) => ({
        userId: r.user_id, name: n.get(r.user_id) ?? "—", points: r.points, exactHits: r.exact_hits, outcomeHits: r.outcome_hits,
        rank: r.rank, prevRank: r.prev_rank, role: (roleOf.get(r.user_id) as any) ?? "player", isMe: r.user_id === m.id,
      }));
      // Los empatados comparten el puesto: entre ellos, por nombre.
      const byName = new Intl.Collator("es", { sensitivity: "base" });
      standings.sort((a, b) => a.rank - b.rank || byName.compare(a.name, b.name));
      s.leaderName = standings[0] ? (standings[0].isMe ? "Vos" : standings[0].name) : null;
      return { ...s, standings };
    },
    async createGroup(input) {
      await requireMe();
      const err = validateScoring(input.scoring);
      if (err) throw new RepoError(err, "invalid");
      const id = crypto.randomUUID();
      must(await db.from("groups").insert({
        id, tournament_id: input.tournamentId, name: input.name.trim(), prize_description: input.prize?.trim() || null,
        pts_exact: input.scoring.exact, pts_outcome: input.scoring.outcome, pts_champion: input.scoring.champion, pts_scorer: input.scoring.scorer,
      }));
      return id;
    },
    async updateGroup(id, input) {
      const err = validateScoring(input.scoring);
      if (err) throw new RepoError(err, "invalid");
      const rows = must(await db.from("groups").update({
        name: input.name.trim(), prize_description: input.prize?.trim() || null,
        pts_exact: input.scoring.exact, pts_outcome: input.scoring.outcome, pts_champion: input.scoring.champion, pts_scorer: input.scoring.scorer,
      }).eq("id", id).select("id")) as any[];
      if (!rows.length) throw new RepoError("No tenés permiso para editar este grupo", "forbidden");
    },
    async deleteGroup(id) {
      const rows = must(await db.from("groups").delete().eq("id", id).select("id")) as any[];
      if (!rows.length) throw new RepoError("No tenés permiso para borrar este grupo", "forbidden");
    },
    async removeMember(groupId, userId) {
      const rows = must(await db.from("memberships").delete().eq("group_id", groupId).eq("user_id", userId).select("user_id")) as any[];
      if (!rows.length) throw new RepoError("No tenés permiso para quitar a este miembro", "forbidden");
    },
    async regenerateCode(groupId) {
      return must(await db.rpc("regenerate_invite_code", { p_group: groupId })) as string;
    },
    async joinGroup(code) {
      await requireMe();
      return must(await db.rpc("join_group", { p_code: code })) as string;
    },
    async previewInvite(code) {
      const rows = must(await db.rpc("preview_invite", { p_code: code })) as any[];
      const r = rows[0];
      return r ? { groupId: r.group_id, groupName: r.group_name, tournamentName: r.tournament_name, season: r.tournament_season, members: Number(r.members) } : null;
    },

    async adminOverview(): Promise<AdminOverview> {
      await requireAdmin();
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(new Date());
      // Supabase devuelve hasta 1000 filas por consulta: con varias temporadas hay que paginar.
      const allMatches = async () => {
        const rows: any[] = [];
        for (;;) {
          const page = must(await db.from("matches").select("tournament_id, status, kickoff_at, home_goals_90, manual_override").order("id").range(rows.length, rows.length + 999)) as any[];
          rows.push(...page);
          if (page.length < 1000) return rows;
        }
      };
      const [ts, ms, runs, usage, users, admins] = await Promise.all([
        db.from("tournaments").select(TOURNAMENT_COLS).order("name"),
        allMatches(),
        db.from("sync_runs").select("tournament_id, kind, status, started_at, changes, error").order("started_at", { ascending: false }).limit(40),
        db.from("api_usage").select("requests").eq("day", day).maybeSingle(),
        db.from("profiles").select("id", { count: "exact", head: true }),
        db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin"),
      ]);
      const tRows = (must(ts) as any[]).map(toTournament);
      const mRows = ms;
      // Con la service key: el admin global no ve por RLS los grupos ajenos.
      const gRows = must(await createSupabaseAdmin().from("groups").select("tournament_id")) as any[];
      const rRows = must(runs) as any[];
      const now = new Date();
      const late = (r: any) => isAwaitingResult({ kickoffAt: r.kickoff_at, status: r.status, hasResult: r.home_goals_90 != null }, now);
      return {
        tournaments: tRows.map((t) => {
          const mine = mRows.filter((r) => r.tournament_id === t.id);
          const tr = rRows.filter((r) => r.tournament_id === t.id);
          let streak = 0;
          for (const r of tr) { if (r.status === "error") streak++; else break; }
          return {
            ...t, matchCount: mine.length, pendingResults: mine.filter(late).length, overrides: mine.filter((r) => r.manual_override).length, groupCount: gRows.filter((g) => g.tournament_id === t.id).length,
            lastRun: tr[0] ? { kind: tr[0].kind, status: tr[0].status, startedAt: tr[0].started_at, changes: tr[0].changes, error: tr[0].error } : null,
            failingStreak: streak,
          };
        }),
        usersCount: users.count ?? 0,
        adminsCount: admins.count ?? 0,
        apiUsageToday: (usage.data as any)?.requests ?? 0,
        apiDailyLimit: footballMode() === "highlightly" ? 100 : apiDailyLimit(),
        apiMode: footballMode(),
        recentRuns: rRows.slice(0, 8).map((r) => ({
          kind: r.kind, status: r.status, startedAt: r.started_at, changes: r.changes, error: r.error,
          tournamentName: tRows.find((t) => t.id === r.tournament_id)?.name ?? null,
        })),
      };
    },
    async createTournament(input) {
      await requireAdmin();
      const id = crypto.randomUUID();
      must(await db.from("tournaments").insert({
        id, name: input.name.trim(), season: input.season.trim(), kind: input.kind, source: input.source,
        api_league_id: input.source === "api" ? input.apiLeagueId : null, api_season: input.source === "api" ? input.apiSeason : null,
        has_champion: input.hasChampion, has_scorer: input.hasScorer, accent_color: input.accent,
        auto_sync: !isOnDemand(footballMode()),
      }));
      return id;
    },
    async updateTournament(id, patch) {
      await requireAdmin();
      const row: Record<string, unknown> = {};
      if (patch.autoSync !== undefined) row.auto_sync = patch.autoSync;
      if (patch.status !== undefined) row.status = patch.status;
      if (patch.hasChampion !== undefined) row.has_champion = patch.hasChampion;
      if (patch.hasScorer !== undefined) row.has_scorer = patch.hasScorer;
      if (patch.scorerSuggestions !== undefined) row.scorer_suggestions = patch.scorerSuggestions;
      must(await db.from("tournaments").update(row).eq("id", id));
    },
    async deleteTournament(id) {
      await requireAdmin();
      const { count, error } = await createSupabaseAdmin().from("groups").select("id", { count: "exact", head: true }).eq("tournament_id", id);
      if (error) throw new RepoError(error.message);
      if (count) throw new RepoError("No se puede borrar: hay grupos jugando este torneo", "invalid");
      must(await db.from("tournaments").delete().eq("id", id));
    },
    async addPhase(tournamentId, name) {
      await requireAdmin();
      const max = (await db.from("phases").select("sort_order").eq("tournament_id", tournamentId).order("sort_order", { ascending: false }).limit(1)).data as any[];
      must(await db.from("phases").insert({ tournament_id: tournamentId, name: name.trim(), sort_order: (max?.[0]?.sort_order ?? 0) + 10 }));
    },
    async editMatch(id, e) {
      const m = await requireAdmin();
      const row: Record<string, unknown> = {
        status: e.status, manual_override: e.manualOverride, updated_by: m.id,
        home_goals_90: e.homeGoals, away_goals_90: e.awayGoals, elapsed: null,
      };
      if (e.kickoffAt !== undefined) row.kickoff_at = e.kickoffAt;
      must(await db.from("matches").update(row).eq("id", id));
    },
    async addMatch(input) {
      const m = await requireAdmin();
      let phase = (await db.from("phases").select("id").eq("tournament_id", input.tournamentId).eq("name", input.phaseName).maybeSingle()).data as any;
      if (!phase) {
        await repo.addPhase(input.tournamentId, input.phaseName);
        phase = (await db.from("phases").select("id").eq("tournament_id", input.tournamentId).eq("name", input.phaseName).single()).data;
      }
      must(await db.from("matches").insert({
        tournament_id: input.tournamentId, phase_id: phase.id, home_team_id: input.homeTeamId, away_team_id: input.awayTeamId,
        placeholder_label: input.placeholder, leg: input.leg, kickoff_at: input.kickoffAt, manual_override: true, updated_by: m.id,
      }));
    },
    async listTeams() {
      const rows = must(await db.from("teams").select(TEAM_COLS).order("name")) as any[];
      return rows.map((r) => toTeam(r)!);
    },
    async saveTournamentResult(tournamentId, result) {
      await requireAdmin();
      const candidates = result.candidates.filter((c) => c.name.trim());
      must(await db.from("tournament_results").upsert({
        tournament_id: tournamentId, champion_team_id: result.championTeamId, scorer_candidates: candidates, top_scorer_names: resolveTopScorers(candidates),
      }, { onConflict: "tournament_id" }));
    },
    async listUsers() {
      await requireAdmin();
      const admin = createSupabaseAdmin();
      const [profiles, mems] = await Promise.all([
        admin.from("profiles").select("id, name, email, username, role, auth_provider").order("name"),
        admin.from("memberships").select("user_id").eq("role", "admin"),
      ]);
      const counts = new Map<string, number>();
      for (const r of must(mems) as any[]) counts.set(r.user_id, (counts.get(r.user_id) ?? 0) + 1);
      return (must(profiles) as any[]).map((p) => ({
        id: p.id, name: p.name, email: p.email, username: p.username, role: p.role, provider: p.auth_provider, groupsAdmin: counts.get(p.id) ?? 0,
      }));
    },
    async setUserRole(userId, role) {
      await requireAdmin();
      const rows = must(await db.from("profiles").update({ role }).eq("id", userId).select("id")) as any[];
      if (!rows.length) throw new RepoError("No se pudo cambiar el rol", "forbidden");
    },
    async resetPassword(userId, newPassword) {
      await requireAdmin();
      if (newPassword.length < 8) throw new RepoError("Usá al menos 8 caracteres", "invalid");
      const admin = createSupabaseAdmin();
      const { error } = await admin.auth.admin.updateUserById(userId, { password: newPassword });
      if (error) throw new RepoError(error.message);
    },
    async runSync(force) {
      await requireAdmin();
      const admin = createSupabaseAdmin();
      const store = createSupabaseSyncStore(admin);
      const api = getFootballApi(await store.anchor());
      // Sin sync automática, "Actualizar todo" trae todos los torneos sin terminar.
      const summary = await runSync({ store, api, dailyLimit: apiDailyLimit(), force: force ?? (isOnDemand(api.mode) ? {} : undefined) });
      summary.notifications = await notifyIfConfigured(createSupabasePushStore(admin));
      return summary;
    },
    async searchLeagues(q) {
      await requireAdmin();
      const store = createSupabaseSyncStore(createSupabaseAdmin());
      const api = getFootballApi(new Date());
      if (api.mode === "live") {
        const used = await store.usageToday();
        if (used >= apiDailyLimit()) throw new RepoError("Se llegó al tope diario de API-Football. Probá mañana o cargá el torneo a mano.");
        await store.bumpUsage(1);
      }
      const list = await api.searchLeagues(q);
      return list.slice(0, 12).map((l) => ({
        id: l.league.id, name: l.league.name, country: l.country.name,
        seasons: l.seasons.map((s) => ({ year: s.year, current: s.current })).sort((a, b) => b.year - a.year).slice(0, 4),
      }));
    },
  };
  return repo;
}
