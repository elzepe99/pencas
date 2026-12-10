import { describe, expect, it } from "vitest";
import { matchBackup, backupAdds } from "./backup";
import type { KnownMatch } from "./client";
import { createHighlightlyApi, goalsFromEvents, highlightlyRound, highlightlyToFixtures, needsDetail, unconfirmedTimes, type HlEvent, type HlMatch } from "./highlightly";
import { mapApiFixture, phaseNameFromRound } from "./mapping";
import { runSync, type SyncStore } from "./runner";

const H = { id: 10, name: "Deportes Tolima" }, A = { id: 20, name: "O'Higgins" };
const hl = (over: Partial<HlMatch> = {}, description = "Finished", current: string | null = "1 - 0"): HlMatch => ({
  id: 1, round: "Group Stage - 1", date: "2027-04-07T22:00:00.000Z", league: { id: 11847, season: 2027 }, homeTeam: H, awayTeam: A,
  state: { description, clock: 90, score: { current, penalties: null } }, ...over,
});
const ev = (team: { id: number }, time: string, type = "Goal"): HlEvent => ({ team, time, type });
const known = (over: Partial<KnownMatch> = {}): KnownMatch => ({
  id: "m1", apiFixtureId: 1, manualOverride: false, status: "scheduled", kickoffAt: "2027-04-07T22:00:00.000Z", home: null, away: null, homeName: H.name, awayName: A.name, ...over,
});

describe("Highlightly: resultado a los 90'", () => {
  it("descuenta los goles del alargue (Boca 1-2 Fluminense, 2023)", () => {
    expect(goalsFromEvents(hl({}, "", "1 - 2"), "AET", [ev(A, "36"), ev(H, "72"), ev(A, "99")])).toEqual({ home: 1, away: 1 });
  });
  it("no cuenta la tanda de penales, aunque venga con minuto 91 o 120", () => {
    const shootout = [ev(H, "91", "Penalty"), ev(A, "120+2", "Penalty"), ev(H, "93", "Missed Penalty")];
    expect(goalsFromEvents(hl({}, "", "0 - 1"), "PEN", [ev(A, "82"), ...shootout])).toEqual({ home: 0, away: 1 });
  });
  it("cuenta descuento, penales y goles en contra; no los anulados", () => {
    expect(goalsFromEvents(hl({}, "", "2 - 1"), "FT", [ev(H, "90+7"), ev(H, "20", "Own Goal"), ev(A, "30", "Penalty"), ev(A, "40", "VAR Goal Cancelled")])).toEqual({ home: 2, away: 1 });
  });
  it("marcador con los equipos al revés: mandan los goles (Tolima 1-0 O'Higgins fue 0-1)", () => {
    expect(goalsFromEvents(hl(), "FT", [ev(A, "45+8")])).toEqual({ home: 0, away: 1 });
  });
  it("si los goles no cierran con el marcador, no inventa", () => {
    expect(goalsFromEvents(hl({}, "", "3 - 1"), "PEN", [ev(H, "10")])).toBeNull();
    const [f] = highlightlyToFixtures([hl({}, "Finished after penalties", "3 - 1")], 11847, { now: new Date(), verified: new Map([[1, null]]) });
    expect(mapApiFixture(f)).toMatchObject({ status: "finished", homeGoals90: null, awayGoals90: null });
  });
});

describe("Highlightly: rondas y horarios", () => {
  it("nombres de fases", () => {
    const cup = (r: string, d = "2027-04-01") => phaseNameFromRound(highlightlyRound(r, d, "cup"));
    expect([cup("Qualification Round 1"), cup("Final", "2027-03-11"), cup("Final", "2027-11-27"), cup("Round of 32"), cup("Group Stage - 3")]).toEqual(["Fase previa 1", "Fase previa 3", "Final", "Playoffs", "Fase de grupos"]);
    const uy = (r: string) => phaseNameFromRound(highlightlyRound(r, "2027-03-01", "uruguay"));
    expect([uy("Regular Season - 3"), uy("Apertura - 15"), uy("Torneo Intermedio - 2"), uy("Torneo Intermedio - Final"), uy("Clausura - 9"), uy("Final")])
      .toEqual(["Apertura · Fecha 3", "Apertura · Fecha 15", "Intermedio · Fecha 2", "Final del Intermedio", "Clausura · Fecha 9", "Final del campeonato"]);
  });
  it("toda la fecha a la misma hora = sin confirmar, salvo que falte menos de una semana", () => {
    const round = Array.from({ length: 8 }, (_, i) => hl({ id: i + 1 }, "Not started", null));
    expect(unconfirmedTimes(round, new Date("2027-03-01T00:00:00Z")).size).toBe(8);
    expect(unconfirmedTimes(round, new Date("2027-04-05T00:00:00Z")).size).toBe(0);
    const [f] = highlightlyToFixtures(round, 11847, { now: new Date("2027-03-01T00:00:00Z") });
    expect(mapApiFixture(f).kickoffAt).toBeNull();
  });
});

it("pide el detalle solo cuando hace falta", () => {
  const n = (m: HlMatch, k?: KnownMatch) => needsDetail(m, new Map(k ? [[1, k]] : []));
  expect(n(hl(), known())).toBe(true); // terminó recién
  expect(n(hl(), known({ status: "finished", home: 1, away: 0 }))).toBe(false); // ya estaba igual
  expect(n(hl(), known({ status: "finished", home: 0, away: 1 }))).toBe(true); // no coincide
  expect(n(hl(), known({ manualOverride: true }))).toBe(false);
  expect(n(hl())).toBe(false); // importación de un partido viejo
  expect(n(hl({}, "Finished after penalties", "2 - 1"))).toBe(true);
});

describe("respaldo con ESPN", () => {
  const espn = (home: [string, string], away: [string, string], state: "post" | "pre" = "post", date = "2027-04-07T22:00Z") => ({
    id: "401", date, season: { year: 2027, slug: "group-stage" }, status: { period: 2, type: { name: state === "post" ? "STATUS_FULL_TIME" : "STATUS_SCHEDULED", state, completed: state === "post" } },
    competitions: [{ competitors: [{ homeAway: "home", score: home[1], team: { id: "5", displayName: home[0] } }, { homeAway: "away", score: away[1], team: { id: "6", displayName: away[0] } }] }],
  });
  /** Responde como los dos sitios: Highlightly con `status`, ESPN con los partidos dados. */
  function setup(status: number, events: unknown[], rows: KnownMatch[]) {
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(new URL(url).hostname);
      return url.includes("espn") ? Response.json({ events }) : new Response("{}", { status });
    }) as unknown as typeof fetch;
    const updates: { id: string; patch: Record<string, unknown> }[] = [];
    const runs: { status: string; error?: string }[] = [];
    let usage = 0;
    const store = {
      planState: async () => ({ tournaments: [{ id: "t", source: "api", autoSync: false, apiLeagueId: 11847, apiSeason: 2027, lastFixtureSyncAt: null }], matches: [] }),
      knownMatches: async () => rows, bumpUsage: async (n: number) => (usage += n),
      updateMatch: async (id: string, patch: Record<string, unknown>) => { updates.push({ id, patch }); },
      markFixtureSynced: async () => {}, logRun: async (r: { status: string; error?: string }) => { runs.push(r); },
      insertMatches: async () => { throw new Error("el respaldo no crea partidos"); },
    } as unknown as SyncStore;
    const run = (force: { tournamentId?: string } | undefined = {}) => runSync({ store, api: createHighlightlyApi("clave", fetchImpl), force });
    return { run, calls, updates, runs, usage: () => usage };
  }

  it("sin consultas disponibles, completa el resultado con ESPN y lo avisa", async () => {
    const s = setup(429, [espn(["Tolima", "2"], ["O'Higgins", "0"])], [known()]);
    const r = await s.run();
    expect(s.updates).toEqual([{ id: "m1", patch: { status: "finished", home_goals_90: 2, away_goals_90: 0, elapsed: null } }]);
    expect(r).toMatchObject({ changes: 1, errors: [] });
    expect(r.notes[0]).toContain("se usó ESPN");
    expect(s.runs[0]).toMatchObject({ status: "ok" });
    expect(s.usage()).toBe(1);
  });
  it("no pisa resultados ya cargados ni partidos a mano", async () => {
    const s = setup(500, [espn(["Tolima", "0"], ["O'Higgins", "0"])], [known({ status: "finished", home: 4, away: 0 })]);
    await s.run();
    const manual = setup(500, [espn(["Tolima", "0"], ["O'Higgins", "0"])], [known({ manualOverride: true })]);
    await manual.run();
    expect([s.updates, manual.updates]).toEqual([[], []]);
  });
  it("si no hay partidos importados, da error en vez de crearlos con otros ids", async () => {
    const s = setup(429, [espn(["Tolima", "2"], ["O'Higgins", "0"])], []);
    expect((await s.run()).errors[0]).toContain("Para importar un torneo");
    expect(s.calls).toEqual(["soccer.highlightly.net"]);
  });
  it("el cron no consulta ninguna de las dos", async () => {
    const s = setup(200, [], [known()]);
    const r = await runSyncWithoutForce(s);
    expect([r.requests, s.calls]).toEqual([0, []]);
  });
  const runSyncWithoutForce = (s: ReturnType<typeof setup>) => s.run(null as unknown as undefined);

  it("si las fuentes tienen la localía al revés, da vuelta el resultado", () => {
    const f = { fixture: { id: 9, date: "2027-04-07T22:00Z", status: { short: "FT" } }, league: { id: 1, season: 2027, round: "Final" }, teams: { home: { id: 5, name: "O'Higgins" }, away: { id: 6, name: "Tolima" } }, goals: { home: 3, away: 1 }, score: { fulltime: { home: 3, away: 1 } } };
    const [m] = matchBackup([f], [known()]);
    expect(m.incoming).toMatchObject({ homeGoals90: 1, awayGoals90: 3 });
    expect(backupAdds(m)).toBe(true);
  });
  it("otro rival u otra fecha no es el mismo partido", () => {
    const f = (away: string, date: string) => ({ fixture: { id: 9, date, status: { short: "FT" } }, league: { id: 1, season: 2027, round: "" }, teams: { home: { id: 5, name: "Tolima" }, away: { id: 6, name: away } }, goals: { home: 1, away: 0 }, score: { fulltime: { home: 1, away: 0 } } });
    expect(matchBackup([f("Nacional", "2027-04-07T22:00Z"), f("O'Higgins", "2027-04-14T22:00Z")], [known()])).toEqual([]);
  });
});
