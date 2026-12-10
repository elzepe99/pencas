import type { SupabaseClient } from "@supabase/supabase-js";
import type { SyncStore } from "./runner";
import { shortNameFor } from "./runner";

/** SyncStore sobre Supabase con la service role key (salta RLS; solo servidor). */
export function createSupabaseSyncStore(db: SupabaseClient): SyncStore {
  const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
    if (r.error) throw new Error(r.error.message);
    return r.data as T;
  };
  return {
    async anchor() {
      const r = await db.from("app_settings").select("value").eq("key", "demo_anchor").maybeSingle();
      return r.data?.value ? new Date(r.data.value as string) : new Date();
    },
    async usageToday() {
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(new Date());
      const r = await db.from("api_usage").select("requests").eq("day", day).maybeSingle();
      return r.data?.requests ?? 0;
    },
    async bumpUsage(n) {
      return must(await db.rpc("bump_api_usage", { p_count: n })) as number;
    },
    async planState(requestedId) {
      const base = db.from("tournaments").select("id, source, auto_sync, api_league_id, api_season, last_fixture_sync_at, status");
      const tournaments = must(await (requestedId && /^[0-9a-f-]{36}$/i.test(requestedId) ? base.or(`status.neq.finished,id.eq.${requestedId}`) : base.neq("status", "finished"))) as {
        id: string; source: "api" | "manual"; auto_sync: boolean; api_league_id: number | null; api_season: number | null; last_fixture_sync_at: string | null;
      }[];
      const ids = tournaments.map((t) => t.id);
      const matches = ids.length
        ? (must(await db.from("matches").select("tournament_id, api_fixture_id, kickoff_at, status, manual_override").in("tournament_id", ids).in("status", ["scheduled", "live"])) as {
            tournament_id: string; api_fixture_id: number | null; kickoff_at: string | null; status: "scheduled" | "live"; manual_override: boolean;
          }[])
        : [];
      return {
        tournaments: tournaments.map((t) => ({ id: t.id, source: t.source, autoSync: t.auto_sync, apiLeagueId: t.api_league_id, apiSeason: t.api_season, lastFixtureSyncAt: t.last_fixture_sync_at })),
        matches: matches.map((m) => ({ tournamentId: m.tournament_id, apiFixtureId: m.api_fixture_id, kickoffAt: m.kickoff_at, status: m.status, manualOverride: m.manual_override })),
      };
    },
    async ensureTeams(teams) {
      const map = new Map<number, string>();
      const apiIds = [...new Set(teams.map((t) => t.apiId))];
      if (!apiIds.length) return map;
      const existing = must(await db.from("teams").select("id, api_team_id").in("api_team_id", apiIds)) as { id: string; api_team_id: number }[];
      for (const t of existing) map.set(t.api_team_id, t.id);
      const missing = teams.filter((t, i, arr) => !map.has(t.apiId) && arr.findIndex((x) => x.apiId === t.apiId) === i);
      if (missing.length) {
        const inserted = must(await db.from("teams").insert(missing.map((t) => ({ name: t.name.slice(0, 60), short_name: shortNameFor(t.name), logo_url: t.logo, api_team_id: t.apiId }))).select("id, api_team_id")) as { id: string; api_team_id: number }[];
        for (const t of inserted) map.set(t.api_team_id, t.id);
      }
      return map;
    },
    async ensurePhases(tournamentId, phases) {
      const map = new Map<string, string>();
      const existing = must(await db.from("phases").select("id, name").eq("tournament_id", tournamentId)) as { id: string; name: string }[];
      for (const p of existing) map.set(p.name, p.id);
      const missing = phases.filter((p) => !map.has(p.name));
      if (missing.length) {
        const inserted = must(await db.from("phases").insert(missing.map((p) => ({ tournament_id: tournamentId, name: p.name, sort_order: p.order, api_round: p.apiRound }))).select("id, name")) as { id: string; name: string }[];
        for (const p of inserted) map.set(p.name, p.id);
      }
      return map;
    },
    async matchesByFixtureIds(ids) {
      if (!ids.length) return [];
      const rows = must(await db.from("matches").select("id, api_fixture_id, manual_override, status, kickoff_at, home_goals_90, away_goals_90, home_team_id, away_team_id").in("api_fixture_id", ids)) as {
        id: string; api_fixture_id: number; manual_override: boolean; status: "scheduled"; kickoff_at: string | null;
        home_goals_90: number | null; away_goals_90: number | null; home_team_id: string | null; away_team_id: string | null;
      }[];
      return rows.map((r) => ({
        id: r.id, apiFixtureId: Number(r.api_fixture_id), manualOverride: r.manual_override, status: r.status, kickoffAt: r.kickoff_at,
        homeGoals90: r.home_goals_90, awayGoals90: r.away_goals_90, homeTeamId: r.home_team_id, awayTeamId: r.away_team_id,
      }));
    },
    async knownMatches(tournamentId) {
      const rows = must(await db.from("matches")
        .select("id, api_fixture_id, manual_override, status, kickoff_at, home_goals_90, away_goals_90, home:teams!matches_home_team_id_fkey(name), away:teams!matches_away_team_id_fkey(name)")
        .eq("tournament_id", tournamentId).not("api_fixture_id", "is", null)) as unknown as {
        id: string; api_fixture_id: number; manual_override: boolean; status: "scheduled"; kickoff_at: string | null;
        home_goals_90: number | null; away_goals_90: number | null; home: { name: string } | null; away: { name: string } | null;
      }[];
      return rows.map((r) => ({
        id: r.id, apiFixtureId: Number(r.api_fixture_id), manualOverride: r.manual_override, status: r.status, kickoffAt: r.kickoff_at,
        home: r.home_goals_90, away: r.away_goals_90, homeName: r.home?.name ?? null, awayName: r.away?.name ?? null,
      }));
    },
    async updateMatch(id, patch) {
      // Filtro extra por manual_override: aunque otra corrida lo haya marcado recién, no se pisa.
      must(await db.from("matches").update(patch).eq("id", id).eq("manual_override", false));
    },
    async insertMatches(rows) {
      must(await db.from("matches").insert(rows.map((r) => ({
        tournament_id: r.tournamentId, phase_id: r.phaseId, home_team_id: r.homeTeamId, away_team_id: r.awayTeamId, leg: r.leg,
        kickoff_at: r.kickoffAt, status: r.status, home_goals_90: r.homeGoals90, away_goals_90: r.awayGoals90, api_fixture_id: r.apiFixtureId,
      }))));
    },
    async markFixtureSynced(tournamentId, at, status) {
      must(await db.from("tournaments").update({ last_fixture_sync_at: at.toISOString(), ...(status ? { status } : {}) }).eq("id", tournamentId));
    },
    async logRun(run) {
      must(await db.from("sync_runs").insert({
        tournament_id: run.tournamentId, kind: run.kind, status: run.status, requests: run.requests, changes: run.changes,
        error: run.error ?? null, started_at: run.startedAt.toISOString(), finished_at: new Date().toISOString(),
      }));
    },
  };
}
