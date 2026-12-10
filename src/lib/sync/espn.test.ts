import { afterEach, describe, expect, it, vi } from "vitest";
import { footballMode } from "./client";
import { createEspnApi, espnStatus, espnToFixtures, type EspnEvent } from "./espn";
import { inferLegs, mapApiFixture, phaseNameFromRound, phaseOrder, tournamentStatusFrom } from "./mapping";
import { planSync } from "./planner";
import { runSync, type SyncStore } from "./runner";

type Goal = [team: number, seconds: number, shootout?: boolean];
let nextId = 1;
const ev = (o: { status?: string; state?: "pre" | "in" | "post"; period?: number; date?: string; slug?: string; year?: number; teams?: [number, number]; names?: [string, string]; score?: [number, number]; goals?: Goal[] } = {}): EspnEvent => {
  const [h, a] = o.teams ?? [10, 20];
  const [hs, as] = o.score ?? [0, 0];
  return {
    id: String(nextId++), date: o.date ?? "2026-05-10T22:30Z", season: { year: o.year ?? 2026, slug: o.slug ?? "final" },
    status: { clock: 5400, period: o.period ?? 2, type: { name: o.status ?? "STATUS_FULL_TIME", state: o.state ?? "post", completed: (o.state ?? "post") === "post" } },
    competitions: [{
      competitors: [
        { homeAway: "home", score: String(hs), team: { id: String(h), displayName: o.names?.[0] ?? `Equipo ${h}`, logo: "https://x/h.png" } },
        { homeAway: "away", score: String(as), team: { id: String(a), displayName: o.names?.[1] ?? `Equipo ${a}`, logo: "https://x/a.png" } },
      ],
      details: (o.goals ?? []).map(([team, value, shootout]) => ({ scoringPlay: true, shootout: !!shootout, clock: { value }, team: { id: String(team) } })),
    }],
  };
};
const map = (...events: EspnEvent[]) => espnToFixtures(events, 783, 2026).map(mapApiFixture);
const score = (e: EspnEvent) => { const [m] = map(e); return [m.homeGoals90, m.awayGoals90]; };

describe("ESPN: resultado a los 90'", () => {
  it("partido normal, aunque falte el detalle de goles", () => {
    expect(score(ev({ score: [2, 1] }))).toEqual([2, 1]);
  });
  it("descuenta el alargue (final del Mundial 2022: 3-3, pero 2-2 a los 90')", () => {
    expect(score(ev({
      status: "STATUS_FINAL_PEN", period: 5, score: [3, 3],
      goals: [[10, 1343], [10, 2121], [20, 4764], [20, 4859], [10, 6477], [20, 7025], [10, 7300, true], [20, 7350, true]],
    }))).toEqual([2, 2]);
  });
  it("gol en el alargue sin penales (final Copa América 2024: 0-0 a los 90')", () => {
    expect(score(ev({ status: "STATUS_FINAL_AET", period: 4, score: [1, 0], goals: [[10, 6673]] }))).toEqual([0, 0]);
  });
  it("el descuento del segundo tiempo sí cuenta (90'+11')", () => {
    expect(score(ev({ status: "STATUS_FINAL_PEN", period: 5, score: [1, 1], goals: [[10, 2000], [20, 5400]] }))).toEqual([1, 1]);
  });
  it("con alargue y sin detalle completo no inventa: queda para cargar a mano", () => {
    expect(score(ev({ status: "STATUS_FINAL_AET", period: 4, score: [2, 1], goals: [[10, 100]] }))).toEqual([null, null]);
  });
  it("sin empezar no tiene goles aunque ESPN mande 0-0", () => {
    const [m] = map(ev({ status: "STATUS_SCHEDULED", state: "pre", period: 0 }));
    expect([m.status, m.homeGoals90, m.awayGoals90]).toEqual(["scheduled", null, null]);
  });
});

describe("ESPN: estados, equipos y fases", () => {
  it("deduce los estados que no conoce", () => {
    const s = (state: "pre" | "in" | "post", period: number, completed = true) => espnStatus({ period, type: { name: "STATUS_NUEVO", state, completed } });
    expect([s("pre", 0), s("in", 2), s("in", 3), s("in", 5), s("post", 2), s("post", 2, false)]).toEqual(["NS", "2H", "ET", "P", "FT", "ABD"]);
  });
  it("los equipos ficticios de los cruces quedan sin definir", () => {
    const [f] = espnToFixtures([ev({ names: ["Quarterfinal 1 Winner", "Boston River"] })], 783, 2026);
    expect([f.teams.home.id, f.teams.away.id]).toEqual([0, 20]);
  });
  it("numera las fechas del Uruguayo por torneo", () => {
    const list = map(
      ev({ slug: "torneo-apertura", date: "2026-02-13T22:00Z", teams: [1, 3] }),
      ev({ slug: "torneo-apertura", date: "2026-02-06T22:00Z", teams: [1, 2] }),
      ev({ slug: "torneo-clausura", date: "2026-08-07T22:00Z", teams: [2, 1] }),
    );
    expect(list.map((m) => phaseNameFromRound(m.apiRound))).toEqual(["Apertura · Fecha 2", "Apertura · Fecha 1", "Clausura · Fecha 1"]);
  });
  it("ordena las fases: Intermedio, su final, Clausura y la final del campeonato", () => {
    const names = ["torneo-intermedio", "intermedio-final", "torneo-clausura", "championship-playoff-semifinal", "championship-playoff-finals"]
      .map((slug) => phaseNameFromRound(map(ev({ slug }))[0].apiRound));
    const orders = names.map(phaseOrder);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
    expect(new Set(orders).size).toBe(5);
  });
  it("ida y vuelta, y descarta otra temporada", () => {
    const a = ev({ slug: "round-of-16", date: "2026-08-12T00:00Z", teams: [1, 2] });
    const b = ev({ slug: "round-of-16", date: "2026-08-19T00:00Z", teams: [2, 1] });
    const list = map(a, b, ev({ year: 2025 }));
    expect(list).toHaveLength(2);
    expect([...inferLegs(list).values()]).toEqual(["Ida", "Vuelta"]);
  });
  it("estado del torneo: termina recién con la final jugada", () => {
    const groups = ev({ slug: "group-stage" });
    expect(tournamentStatusFrom(map(ev({ status: "STATUS_SCHEDULED", state: "pre" })))).toBe("upcoming");
    expect(tournamentStatusFrom(map(groups))).toBe("live");
    expect(tournamentStatusFrom(map(groups, ev()))).toBe("finished");
  });
});

describe("ESPN: pedidos", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("un solo request por torneo y errores claros", async () => {
    const fetchOk = vi.fn<(url: string) => Promise<Response>>(async () => Response.json({ events: [ev()] }));
    expect(await createEspnApi(fetchOk as unknown as typeof fetch).fixturesBySeason(783, 2026)).toHaveLength(1);
    expect(fetchOk).toHaveBeenCalledTimes(1);
    expect(fetchOk.mock.calls[0][0]).toContain("/conmebol.libertadores/scoreboard?dates=2026");
    const down = createEspnApi((async () => new Response("", { status: 503 })) as unknown as typeof fetch);
    await expect(down.fixturesBySeason(783, 2026)).rejects.toThrow("503");
    const changed = createEspnApi((async () => Response.json({})) as unknown as typeof fetch);
    await expect(changed.fixturesBySeason(783, 2026)).rejects.toThrow("formato");
  });
  it("el cron no pide nada; el admin puede pedir todos o uno", () => {
    const t = (id: string) => ({ id, source: "api" as const, autoSync: false, apiLeagueId: 783, apiSeason: 2026, lastFixtureSyncAt: null });
    const base = { now: new Date(), tournaments: [t("a"), t("b")], matches: [], usedToday: 0, dailyLimit: 90 };
    expect(planSync(base).requests).toHaveLength(0);
    expect(planSync({ ...base, force: {} }).requests).toHaveLength(2);
    expect(planSync({ ...base, force: { tournamentId: "b" } }).requests).toHaveLength(1);
  });
  it("desde el cron no pide nada, aunque el torneo tenga la sync automática prendida", async () => {
    const fetchSpy = vi.fn<(url: string) => Promise<Response>>(async () => Response.json({ events: [] }));
    const store = {
      planState: async () => ({
        tournaments: [{ id: "a", source: "api", autoSync: true, apiLeagueId: 783, apiSeason: 2026, lastFixtureSyncAt: null }],
        matches: [{ tournamentId: "a", apiFixtureId: 1, kickoffAt: new Date().toISOString(), status: "live", manualOverride: false }],
      }),
    } as unknown as SyncStore;
    const r = await runSync({ store, api: createEspnApi(fetchSpy as unknown as typeof fetch) });
    expect(r).toMatchObject({ requests: 0, errors: [] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("Highlightly es la fuente por defecto, aunque falte su clave o haya otra cargada", () => {
    vi.stubEnv("API_FOOTBALL_MOCK", "");
    vi.stubEnv("API_FOOTBALL_KEY", "x");
    vi.stubEnv("FOOTBALL_PROVIDER", "");
    vi.stubEnv("HIGHLIGHTLY_API_KEY", "");
    expect(footballMode()).toBe("highlightly");
    vi.stubEnv("FOOTBALL_PROVIDER", "espn");
    expect(footballMode()).toBe("espn");
    vi.stubEnv("FOOTBALL_PROVIDER", "api-football");
    expect(footballMode()).toBe("live");
  });
});
