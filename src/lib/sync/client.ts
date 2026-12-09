import type { ApiEnvelope, ApiFixture, ApiLeague } from "./types";
import libMock from "./mocks/fixtures-13-2027.json";
import sudMock from "./mocks/fixtures-11-2027.json";
import uruMock from "./mocks/fixtures-268-2027.json";
import leaguesMock from "./mocks/leagues.json";

const BASE = "https://v3.football.api-sports.io";

export interface FootballApi {
  readonly mode: "live" | "mock";
  fixturesBySeason(league: number, season: number): Promise<ApiFixture[]>;
  fixturesByIds(ids: number[]): Promise<ApiFixture[]>;
  searchLeagues(q: string): Promise<ApiLeague[]>;
}

export class ApiFootballError extends Error {}

/** Cliente real. La key vive solo en el servidor (API_FOOTBALL_KEY). */
export function createApiFootball(key: string, fetchImpl: typeof fetch = fetch): FootballApi {
  async function get<T>(path: string, params: Record<string, string>): Promise<T[]> {
    const url = `${BASE}${path}?${new URLSearchParams(params)}`;
    const res = await fetchImpl(url, { headers: { "x-apisports-key": key }, cache: "no-store" });
    if (!res.ok) throw new ApiFootballError(`API-Football respondió ${res.status} en ${path}`);
    const body = (await res.json()) as ApiEnvelope<T>;
    const errs = body.errors;
    const hasErr = Array.isArray(errs) ? errs.length > 0 : errs && typeof errs === "object" && Object.keys(errs).length > 0;
    if (hasErr) throw new ApiFootballError(`API-Football: ${JSON.stringify(errs)}`);
    return body.response;
  }
  return {
    mode: "live",
    fixturesBySeason: (league, season) => get<ApiFixture>("/fixtures", { league: String(league), season: String(season), timezone: "UTC" }),
    fixturesByIds: (ids) => get<ApiFixture>("/fixtures", { ids: ids.join("-"), timezone: "UTC" }),
    searchLeagues: (q) => get<ApiLeague>("/leagues", { search: q }),
  };
}

type MockFile = { _anchor: string; response: ApiFixture[] };
const MOCKS: Record<string, MockFile> = {
  "13-2027": libMock as unknown as MockFile,
  "11-2027": sudMock as unknown as MockFile,
  "268-2027": uruMock as unknown as MockFile,
};

/**
 * Cliente mock: lee los JSON de src/lib/sync/mocks (forma real de la API) y corre las fechas
 * al "ancla" del seed, para que coincidan con los partidos cargados. No gasta requests.
 */
export function createMockApiFootball(anchor: Date): FootballApi {
  const shift = (f: ApiFixture, from: string): ApiFixture => ({
    ...f,
    fixture: { ...f.fixture, date: new Date(Date.parse(f.fixture.date) - Date.parse(from) + anchor.getTime()).toISOString() },
  });
  const all = () => Object.values(MOCKS).flatMap((m) => m.response.map((f) => shift(f, m._anchor)));
  return {
    mode: "mock",
    async fixturesBySeason(league, season) {
      const file = MOCKS[`${league}-${season}`];
      return file ? file.response.map((f) => shift(f, file._anchor)) : [];
    },
    async fixturesByIds(ids) {
      const set = new Set(ids);
      return all().filter((f) => set.has(f.fixture.id));
    },
    async searchLeagues(q) {
      const needle = q.trim().toLowerCase();
      const list = (leaguesMock as unknown as { response: ApiLeague[] }).response;
      return needle ? list.filter((l) => `${l.league.name} ${l.country.name}`.toLowerCase().includes(needle)) : list;
    },
  };
}

export function isMockMode(): boolean {
  return process.env.API_FOOTBALL_MOCK === "1" || !process.env.API_FOOTBALL_KEY;
}

export function getFootballApi(anchor: Date): FootballApi {
  return isMockMode() ? createMockApiFootball(anchor) : createApiFootball(process.env.API_FOOTBALL_KEY!);
}
