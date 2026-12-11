import { inferLegs, mapApiFixture, mergeMatch, phaseNameFromRound, phaseOrder, tournamentStatusFrom, type MappedFixture, type MatchPatch, type StoredMatch } from "./mapping";
import { planSync, type PlanMatch, type PlanTournament, type PlannedRequest } from "./planner";
import { isOnDemand, type FootballApi, type KnownMatch, type SyncMode } from "./client";
import { backupAdds, matchBackup } from "./backup";
import type { ApiFixture } from "./types";
import type { MatchStatus, TournamentStatus } from "@/lib/domain/types";
import type { NotifySummary } from "@/lib/push/runner";

/** Lo que la sync necesita de la base. Hay una implementación para Supabase y otra para el modo demo. */
export interface SyncStore {
  anchor(): Promise<Date>;
  usageToday(): Promise<number>;
  bumpUsage(n: number): Promise<number>;
  /** Torneos sin terminar, más el que el admin haya pedido actualizar aunque esté terminado. */
  planState(requestedId?: string): Promise<{ tournaments: PlanTournament[]; matches: PlanMatch[] }>;
  ensureTeams(teams: { apiId: number; name: string; logo: string | null }[]): Promise<Map<number, string>>;
  ensurePhases(tournamentId: string, phases: { name: string; order: number; apiRound: string }[]): Promise<Map<string, string>>;
  matchesByFixtureIds(ids: number[]): Promise<(StoredMatch & { apiFixtureId: number })[]>;
  /** Los partidos del torneo que vinieron de la fuente, con los nombres de los equipos. */
  knownMatches(tournamentId: string): Promise<KnownMatch[]>;
  updateMatch(id: string, patch: MatchPatch & { elapsed?: number | null }): Promise<void>;
  insertMatches(rows: {
    tournamentId: string; phaseId: string; homeTeamId: string | null; awayTeamId: string | null; leg: "Ida" | "Vuelta" | null;
    kickoffAt: string | null; status: MatchStatus; homeGoals90: number | null; awayGoals90: number | null; apiFixtureId: number;
  }[]): Promise<void>;
  markFixtureSynced(tournamentId: string, at: Date, status?: TournamentStatus): Promise<void>;
  logRun(run: { tournamentId: string | null; kind: "fixtures" | "live" | "plan"; status: "ok" | "error" | "skipped"; requests: number; changes: number; error?: string; startedAt: Date }): Promise<void>;
}

export interface SyncSummary {
  mode: SyncMode;
  requests: number;
  changes: number;
  skippedByOverride: number;
  errors: string[];
  notes: string[];
  /** Avisos push mandados después de la sync (null si no hay claves VAPID). */
  notifications?: NotifySummary | null;
}

export async function runSync(opts: {
  store: SyncStore;
  api: FootballApi;
  now?: Date;
  dailyLimit?: number;
  force?: { tournamentId?: string };
}): Promise<SyncSummary> {
  const { store, api } = opts;
  const now = opts.now ?? new Date();
  const dailyLimit = opts.dailyLimit ?? 90;
  const summary: SyncSummary = { mode: api.mode, requests: 0, changes: 0, skippedByOverride: 0, errors: [], notes: [] };

  const state = await store.planState(opts.force?.tournamentId);
  const usedToday = api.mode === "live" ? await store.usageToday() : 0;
  // Highlightly y ESPN van por torneo completo: solo corren cuando lo pide un admin, nunca desde el cron.
  const tournaments = isOnDemand(api.mode) ? state.tournaments.map((t) => ({ ...t, autoSync: false })) : state.tournaments;
  const plan = planSync({ now, tournaments, matches: state.matches, usedToday, dailyLimit, force: opts.force });
  for (const s of plan.skipped) if (s.reason === "budget") summary.notes.push(`Tope diario alcanzado (${dailyLimit}): ${s.detail}. Cargá a mano desde el panel.`);

  if (!plan.requests.length) {
    if (plan.skipped.some((s) => s.reason === "budget")) {
      await store.logRun({ tournamentId: opts.force?.tournamentId ?? null, kind: "plan", status: "skipped", requests: 0, changes: 0, error: "Tope diario de API-Football alcanzado", startedAt: now });
    }
    return summary;
  }

  for (const req of plan.requests) {
    const startedAt = new Date();
    const usedBefore = api.requestsUsed?.() ?? 0;
    let spent = 1;
    let changes = 0;
    try {
      if (api.mode === "live") await store.bumpUsage(1);
      const known = req.kind === "fixtures" && api.mode === "highlightly" ? await store.knownMatches(req.tournamentId) : [];
      let fixtures: ApiFixture[];
      try {
        fixtures = req.kind === "fixtures" ? await api.fixturesBySeason(req.league, req.season, new Map(known.map((k) => [k.apiFixtureId, k]))) : await api.fixturesByIds(req.fixtureIds);
      } catch (e) {
        if (req.kind !== "fixtures" || !api.backup) throw e;
        const why = message(e);
        // El respaldo solo completa partidos que ya están: para importar un torneo hace falta la fuente principal.
        if (!known.length) throw new Error(`${why}. Para importar un torneo hace falta esa fuente: probá más tarde.`);
        const r = await applyBackup(store, known, await api.backup.fixturesBySeason(req.league, req.season).catch((b) => { throw new Error(`${why}. El respaldo tampoco anduvo: ${message(b)}`); }));
        const note = `${why}: se usó ${api.backup.name} para los resultados que faltaban`;
        spent = (api.requestsUsed?.() ?? usedBefore) - usedBefore + 1;
        summary.changes += r;
        summary.notes.push(`${note}.`);
        await store.markFixtureSynced(req.tournamentId, now);
        await store.logRun({ tournamentId: req.tournamentId, kind: req.kind, status: "ok", requests: spent, changes: r, error: note, startedAt });
        continue;
      }
      if (api.requestsUsed) spent = api.requestsUsed() - usedBefore;
      const r = await applyFixtures(store, req, fixtures);
      changes = r.changes;
      summary.changes += r.changes;
      summary.skippedByOverride += r.skippedByOverride;
      if (req.kind === "fixtures") await store.markFixtureSynced(req.tournamentId, now, api.mode !== "mock" && fixtures.length ? tournamentStatusFrom(fixtures.map(mapApiFixture)) : undefined);
      await store.logRun({ tournamentId: req.kind === "fixtures" ? req.tournamentId : null, kind: req.kind, status: "ok", requests: spent, changes, startedAt });
    } catch (e) {
      const msg = message(e);
      if (api.requestsUsed) spent = api.requestsUsed() - usedBefore;
      summary.errors.push(msg);
      await store.logRun({ tournamentId: req.kind === "fixtures" ? req.tournamentId : null, kind: req.kind, status: "error", requests: spent, changes, error: msg, startedAt });
    } finally {
      const own = (api.requestsUsed?.() ?? 0) - usedBefore;
      if (own > 0) await store.bumpUsage(own);
      summary.requests += spent;
    }
  }
  return summary;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function applyBackup(store: SyncStore, known: KnownMatch[], fixtures: ApiFixture[]): Promise<number> {
  let changes = 0;
  for (const m of matchBackup(fixtures, known).filter(backupAdds)) {
    const { id, manualOverride, status, kickoffAt, home, away } = m.stored;
    const r = mergeMatch({ id, manualOverride, status, kickoffAt, homeGoals90: home, awayGoals90: away, homeTeamId: null, awayTeamId: null }, m.incoming, () => null);
    if (r.kind === "skip") continue;
    await store.updateMatch(id, { ...r.patch, elapsed: m.incoming.status === "live" && (r.patch.status ?? status) === "live" ? m.incoming.elapsed : null });
    changes++;
  }
  return changes;
}

async function applyFixtures(store: SyncStore, req: PlannedRequest, fixtures: ApiFixture[]) {
  const mapped = fixtures.map(mapApiFixture);
  const teamIds = await store.ensureTeams(
    fixtures.flatMap((f) => [f.teams.home, f.teams.away]).filter((t) => t && t.id).map((t) => ({ apiId: t.id, name: t.name, logo: t.logo ?? null })),
  );
  const teamId = (apiId: number | null) => (apiId == null ? null : teamIds.get(apiId) ?? null);
  const existing = new Map((await store.matchesByFixtureIds(mapped.map((m) => m.apiFixtureId))).map((m) => [m.apiFixtureId, m]));

  let changes = 0;
  let skippedByOverride = 0;
  for (const inc of mapped) {
    const stored = existing.get(inc.apiFixtureId);
    if (!stored) continue;
    const r = mergeMatch(stored, inc, teamId);
    if (r.kind === "skip") { if (r.reason === "manual_override") skippedByOverride++; continue; }
    await store.updateMatch(stored.id, { ...r.patch, elapsed: inc.status === "live" && (r.patch.status ?? stored.status) === "live" ? inc.elapsed : null });
    changes++;
  }

  // Partidos nuevos (solo al traer el fixture completo de un torneo)
  if (req.kind === "fixtures") {
    const fresh = mapped.filter((m) => !existing.has(m.apiFixtureId));
    if (fresh.length) {
      const phases = uniqueBy(fresh.map((m) => ({ name: phaseNameFromRound(m.apiRound), order: phaseOrder(phaseNameFromRound(m.apiRound)), apiRound: m.apiRound })), (p) => p.name);
      const phaseIds = await store.ensurePhases(req.tournamentId, phases);
      const legs = inferLegs(mapped);
      await store.insertMatches(fresh.map((m) => newRow(req.tournamentId, m, phaseIds.get(phaseNameFromRound(m.apiRound))!, teamId, legs.get(m.apiFixtureId) ?? null)));
      changes += fresh.length;
    }
  }
  return { changes, skippedByOverride };
}

function newRow(tournamentId: string, m: MappedFixture, phaseId: string, teamId: (n: number | null) => string | null, leg: "Ida" | "Vuelta" | null) {
  return {
    tournamentId, phaseId, homeTeamId: teamId(m.homeApiTeamId), awayTeamId: teamId(m.awayApiTeamId), leg,
    kickoffAt: m.kickoffAt, status: m.status, homeGoals90: m.homeGoals90, awayGoals90: m.awayGoals90, apiFixtureId: m.apiFixtureId,
  };
}

function uniqueBy<T>(list: T[], key: (t: T) => string): T[] {
  const seen = new Set<string>();
  return list.filter((x) => (seen.has(key(x)) ? false : (seen.add(key(x)), true)));
}

/** Sigla de 3 letras para equipos nuevos que trae la API. */
export function shortNameFor(name: string): string {
  const clean = name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z ]/g, "").trim();
  const words = clean.split(/\s+/).filter((w) => w.length > 2);
  const base = (words.length > 1 && words[0].length <= 4 ? words[1] : words[0] ?? clean) || "EQ";
  return base.slice(0, 3).toUpperCase();
}
