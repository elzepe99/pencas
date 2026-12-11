import { describe, expect, it } from "vitest";
import { goalsAt90, inferLegs, mapApiFixture, mapApiStatus, mergeMatch, phaseNameFromRound, phaseOrder, type StoredMatch } from "./mapping";
import { planSync, type PlanMatch, type PlanTournament } from "./planner";
import type { ApiFixture } from "./types";
import lib from "./mocks/fixtures-13-2027.json";

const fx = (over: Partial<{ short: string; goals: [number | null, number | null]; ft: [number | null, number | null]; et: [number | null, number | null]; pen: [number | null, number | null] }> = {}): ApiFixture => ({
  fixture: { id: 1, date: "2027-04-10T22:30:00-03:00", status: { short: over.short ?? "NS", elapsed: null } },
  league: { id: 13, season: 2027, round: "Quarter-finals" },
  teams: { home: { id: 10, name: "A" }, away: { id: 20, name: "B" } },
  goals: { home: over.goals?.[0] ?? null, away: over.goals?.[1] ?? null },
  score: {
    fulltime: { home: over.ft?.[0] ?? null, away: over.ft?.[1] ?? null },
    extratime: { home: over.et?.[0] ?? null, away: over.et?.[1] ?? null },
    penalty: { home: over.pen?.[0] ?? null, away: over.pen?.[1] ?? null },
  },
});

describe("mapeo de API-Football", () => {
  it("estados", () => {
    expect(mapApiStatus("NS")).toBe("scheduled");
    expect(mapApiStatus("TBD")).toBe("scheduled");
    expect(mapApiStatus("1H")).toBe("live");
    expect(mapApiStatus("HT")).toBe("live");
    expect(mapApiStatus("P")).toBe("live");
    expect(mapApiStatus("FT")).toBe("finished");
    expect(mapApiStatus("AET")).toBe("finished");
    expect(mapApiStatus("PEN")).toBe("finished");
    expect(mapApiStatus("PST")).toBe("postponed");
    expect(mapApiStatus("CANC")).toBe("cancelled");
  });
  it("guarda el resultado a los 90' aunque haya alargue y penales", () => {
    // 1–1 a los 90', 2–1 en el alargue
    expect(goalsAt90(fx({ short: "AET", goals: [2, 1], ft: [1, 1], et: [1, 0] }))).toEqual({ home: 1, away: 1 });
    // 0–0 y penales
    expect(goalsAt90(fx({ short: "PEN", goals: [0, 0], ft: [0, 0], pen: [4, 3] }))).toEqual({ home: 0, away: 0 });
    // jugando el alargue: lo que vale es el 90'
    expect(goalsAt90(fx({ short: "ET", goals: [2, 2], ft: [1, 1] }))).toEqual({ home: 1, away: 1 });
  });
  it("en vivo usa el marcador actual; sin empezar no hay goles", () => {
    expect(goalsAt90(fx({ short: "2H", goals: [1, 0] }))).toEqual({ home: 1, away: 0 });
    expect(goalsAt90(fx({ short: "NS" }))).toEqual({ home: null, away: null });
  });
  it("convierte la fecha a UTC", () => {
    expect(mapApiFixture(fx()).kickoffAt).toBe("2027-04-11T01:30:00.000Z");
  });
  it("traduce rondas a fases", () => {
    expect(phaseNameFromRound("Group Stage - 3")).toBe("Fase de grupos");
    expect(phaseNameFromRound("Round of 16")).toBe("Octavos");
    expect(phaseNameFromRound("Quarter-finals")).toBe("Cuartos");
    expect(phaseNameFromRound("Semi-finals")).toBe("Semis");
    expect(phaseNameFromRound("2nd Round")).toBe("Fase previa 2");
    expect(phaseNameFromRound("Knockout Round Play-offs")).toBe("Playoffs");
    expect(phaseNameFromRound("Apertura - 5")).toBe("Apertura · Fecha 5");
    expect(phaseNameFromRound("Regular Season - 12")).toBe("Fecha 12");
    expect(phaseOrder("Octavos")).toBeLessThan(phaseOrder("Final"));
    expect(phaseOrder("Apertura · Fecha 2")).toBeLessThan(phaseOrder("Clausura · Fecha 1"));
  });
  it("deduce ida y vuelta", () => {
    const legs = inferLegs([
      { apiFixtureId: 2, apiRound: "Round of 16", date: "2027-05-20T00:00:00Z", homeApiTeamId: 20, awayApiTeamId: 10 },
      { apiFixtureId: 1, apiRound: "Round of 16", date: "2027-05-13T00:00:00Z", homeApiTeamId: 10, awayApiTeamId: 20 },
      { apiFixtureId: 3, apiRound: "Final", date: "2027-11-27T00:00:00Z", homeApiTeamId: 10, awayApiTeamId: 30 },
    ]);
    expect(legs.get(1)).toBe("Ida");
    expect(legs.get(2)).toBe("Vuelta");
    expect(legs.has(3)).toBe(false);
  });
  it("lee el mock con la forma real de la API", () => {
    const list = (lib as unknown as { response: ApiFixture[] }).response.map(mapApiFixture);
    expect(list.length).toBeGreaterThan(5);
    expect(list.some((f) => f.status === "live")).toBe(true);
  });
});

describe("override manual vs sync", () => {
  const stored: StoredMatch = {
    id: "m1", manualOverride: false, status: "live", kickoffAt: "2027-04-11T01:30:00.000Z",
    homeGoals90: 1, awayGoals90: 0, homeTeamId: "tA", awayTeamId: "tB",
  };
  const teamId = (api: number | null) => (api === 10 ? "tA" : api === 20 ? "tB" : api === 30 ? "tC" : null);

  it("si el admin marcó no pisar, la sync no toca nada", () => {
    expect(mergeMatch({ ...stored, manualOverride: true }, mapApiFixture(fx({ short: "FT", goals: [3, 0], ft: [3, 0] })), teamId))
      .toEqual({ kind: "skip", reason: "manual_override" });
  });
  it("actualiza resultado y estado al terminar", () => {
    const r = mergeMatch(stored, mapApiFixture(fx({ short: "FT", goals: [2, 0], ft: [2, 0] })), teamId);
    expect(r).toEqual({ kind: "update", patch: { status: "finished", home_goals_90: 2 }, resultChanged: true });
  });
  it("sin cambios no escribe", () => {
    expect(mergeMatch(stored, mapApiFixture(fx({ short: "2H", goals: [1, 0] })), teamId)).toEqual({ kind: "skip", reason: "unchanged" });
  });
  it("completa el cruce cuando la API lo define", () => {
    const r = mergeMatch({ ...stored, status: "scheduled", homeGoals90: null, awayGoals90: null, homeTeamId: null, awayTeamId: null },
      { ...mapApiFixture(fx()), awayApiTeamId: 30 }, teamId);
    expect(r.kind === "update" && r.patch).toEqual({ home_team_id: "tA", away_team_id: "tC" });
  });
  it("una fuente atrasada no deshace un resultado cargado a mano", () => {
    const final: StoredMatch = { ...stored, status: "finished", homeGoals90: 2, awayGoals90: 1 };
    expect(mergeMatch(final, mapApiFixture(fx({ short: "NS" })), teamId)).toEqual({ kind: "skip", reason: "source_behind" });
    expect(mergeMatch(final, mapApiFixture(fx({ short: "2H", goals: [1, 1] })), teamId)).toEqual({ kind: "skip", reason: "source_behind" });
    expect(mergeMatch(stored, mapApiFixture(fx({ short: "NS" })), teamId)).toEqual({ kind: "skip", reason: "source_behind" });
  });
  it("si la fuente trae otro resultado final, manda la fuente", () => {
    const final: StoredMatch = { ...stored, status: "finished", homeGoals90: 2, awayGoals90: 1 };
    expect(mergeMatch(final, mapApiFixture(fx({ short: "FT", goals: [2, 2], ft: [2, 2] })), teamId))
      .toEqual({ kind: "update", patch: { away_goals_90: 2 }, resultChanged: true });
  });
  it("si lo reprogramaron, vuelve a por jugar aunque estuviera terminado", () => {
    const final: StoredMatch = { ...stored, status: "finished", homeGoals90: 2, awayGoals90: 1 };
    const r = mergeMatch(final, { ...mapApiFixture(fx({ short: "NS" })), kickoffAt: "2027-04-18T01:30:00.000Z" }, teamId);
    expect(r).toEqual({ kind: "update", patch: { status: "scheduled", kickoff_at: "2027-04-18T01:30:00.000Z", home_goals_90: null, away_goals_90: null }, resultChanged: true });
  });
  it("postergar no es atraso", () => {
    const r = mergeMatch(stored, mapApiFixture(fx({ short: "PST" })), teamId);
    expect(r.kind === "update" && r.patch.status).toBe("postponed");
  });
  it("detecta cambio de horario", () => {
    const r = mergeMatch({ ...stored, status: "scheduled", homeGoals90: null, awayGoals90: null }, { ...mapApiFixture(fx()), kickoffAt: "2027-04-11T02:00:00.000Z" }, teamId);
    expect(r.kind === "update" && r.patch.kickoff_at).toBe("2027-04-11T02:00:00.000Z");
    expect(r.kind === "update" && r.resultChanged).toBe(false);
  });
});

describe("plan de sync con el plan gratis", () => {
  const now = new Date("2027-04-10T22:00:00Z");
  const t = (id: string, last: string | null, extra: Partial<PlanTournament> = {}): PlanTournament =>
    ({ id, source: "api", autoSync: true, apiLeagueId: 13, apiSeason: 2027, lastFixtureSyncAt: last, ...extra });
  const m = (tournamentId: string, apiFixtureId: number, kickoffAt: string, status: PlanMatch["status"] = "scheduled", manualOverride = false): PlanMatch =>
    ({ tournamentId, apiFixtureId, kickoffAt, status, manualOverride });

  it("un solo request para todos los partidos en vivo de varios torneos", () => {
    const plan = planSync({
      now, usedToday: 0, dailyLimit: 90,
      tournaments: [t("lib", now.toISOString()), t("sud", now.toISOString(), { apiLeagueId: 11 })],
      matches: [m("lib", 1, "2027-04-10T21:30:00Z", "live"), m("sud", 2, "2027-04-10T22:05:00Z"), m("lib", 3, "2027-04-11T22:00:00Z")],
    });
    expect(plan.requests).toEqual([{ kind: "live", fixtureIds: [1, 2] }]);
  });
  it("refresca el fixture cada 2 h si no hay partidos en curso", () => {
    const plan = planSync({
      now, usedToday: 0, dailyLimit: 90,
      tournaments: [t("lib", "2027-04-10T19:59:00Z"), t("uru", "2027-04-10T21:00:00Z", { apiLeagueId: 268 })],
      matches: [],
    });
    expect(plan.requests).toEqual([{ kind: "fixtures", tournamentId: "lib", league: 13, season: 2027 }]);
  });
  it("no refresca fixture de un torneo con partidos en vivo", () => {
    const plan = planSync({ now, usedToday: 0, dailyLimit: 90, tournaments: [t("lib", null)], matches: [m("lib", 1, "2027-04-10T21:00:00Z", "live")] });
    expect(plan.requests.map((r) => r.kind)).toEqual(["live"]);
  });
  it("ignora partidos con override manual y torneos manuales", () => {
    const plan = planSync({
      now, usedToday: 0, dailyLimit: 90,
      tournaments: [t("lib", now.toISOString()), t("man", null, { source: "manual", apiLeagueId: null, apiSeason: null })],
      matches: [m("lib", 1, "2027-04-10T21:30:00Z", "live", true)],
    });
    expect(plan.requests).toEqual([]);
  });
  it("frena al llegar al tope diario (90)", () => {
    const plan = planSync({ now, usedToday: 90, dailyLimit: 90, tournaments: [t("lib", null)], matches: [m("lib", 1, "2027-04-10T21:30:00Z", "live")] });
    expect(plan.requests).toEqual([]);
    expect(plan.skipped.some((s) => s.reason === "budget")).toBe(true);
  });
  it("forzar sync desde el admin ignora el intervalo pero no el tope", () => {
    const plan = planSync({ now, usedToday: 10, dailyLimit: 90, tournaments: [t("lib", now.toISOString())], matches: [], force: { tournamentId: "lib" } });
    expect(plan.requests).toEqual([{ kind: "fixtures", tournamentId: "lib", league: 13, season: 2027 }]);
  });
  it("parte en tandas de 20 ids", () => {
    const many = Array.from({ length: 25 }, (_, i) => m("lib", i + 1, "2027-04-10T21:30:00Z", "live"));
    const plan = planSync({ now, usedToday: 0, dailyLimit: 90, tournaments: [t("lib", now.toISOString())], matches: many });
    expect(plan.requests.map((r) => (r.kind === "live" ? r.fixtureIds.length : 0))).toEqual([20, 5]);
  });
  it("presupuesto diario estimado entra en 90 requests", () => {
    // 3 torneos × 12 refrescos/día + una franja de 2 h de partidos con poll cada 5 min (≈ 26)
    expect(3 * 12 + 26).toBeLessThanOrEqual(90);
  });
});
