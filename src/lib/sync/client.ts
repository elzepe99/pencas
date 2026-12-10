import type { MatchStatus } from "@/lib/domain/types";
import { createEspnApi } from "./espn";
import { createHighlightlyApi } from "./highlightly";
import type { ApiEnvelope, ApiFixture, ApiLeague } from "./types";
import libMock from "./mocks/fixtures-13-2027.json";
import sudMock from "./mocks/fixtures-11-2027.json";
import uruMock from "./mocks/fixtures-268-2027.json";
import leaguesMock from "./mocks/leagues.json";

const BASE = "https://v3.football.api-sports.io";

export type SyncMode = "live" | "mock" | "espn" | "highlightly";

/** Fuentes que se consultan solo cuando lo pide un admin, nunca desde el cron. */
export const isOnDemand = (mode: SyncMode) => mode === "espn" || mode === "highlightly";

/** Un partido que ya está en la base. */
export interface KnownMatch {
  id: string;
  apiFixtureId: number;
  manualOverride: boolean;
  status: MatchStatus;
  kickoffAt: string | null;
  home: number | null;
  away: number | null;
  homeName: string | null;
  awayName: string | null;
}

export interface FootballApi {
  /** live = API-Football (con tope diario) · highlightly y espn = gratis, a pedido del admin · mock = datos de ejemplo */
  readonly mode: SyncMode;
  /** `known`: partidos del torneo que ya están en la base, por id de la fuente. */
  fixturesBySeason(league: number, season: number, known?: Map<number, KnownMatch>): Promise<ApiFixture[]>;
  fixturesByIds(ids: number[]): Promise<ApiFixture[]>;
  searchLeagues(q: string): Promise<ApiLeague[]>;
  /** Consultas gastadas por este cliente (solo en fuentes donde un torneo lleva más de una). */
  requestsUsed?(): number;
  /** Otra fuente para completar resultados si esta falla. Sus ids no son los de la base. */
  backup?: { name: string; fixturesBySeason(league: number, season: number): Promise<ApiFixture[]> };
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

/**
 * De dónde salen los partidos: Highlightly (con ESPN de respaldo) salvo que FOOTBALL_PROVIDER diga otra cosa
 * ("espn", "api-football" o "mock"). Que falte la clave no cambia la fuente: los ids de una no sirven en la otra.
 */
export function footballMode(): SyncMode {
  const provider = process.env.FOOTBALL_PROVIDER?.trim().toLowerCase();
  if (process.env.API_FOOTBALL_MOCK === "1" || provider === "mock") return "mock";
  if (provider === "api-football") return process.env.API_FOOTBALL_KEY ? "live" : "mock";
  return provider === "espn" ? "espn" : "highlightly";
}

const highlightly = () => createHighlightlyApi(process.env.HIGHLIGHTLY_API_KEY?.trim() || undefined);

export function getFootballApi(anchor: Date): FootballApi {
  const mode = footballMode();
  if (mode === "mock") return createMockApiFootball(anchor);
  if (mode === "live") return createApiFootball(process.env.API_FOOTBALL_KEY!);
  return mode === "espn" ? createEspnApi() : highlightly();
}

/** El modo demo usa los datos de ejemplo, salvo que se pida una fuente real a propósito (FOOTBALL_PROVIDER). */
export function getDemoFootballApi(anchor: Date): FootballApi {
  const provider = process.env.FOOTBALL_PROVIDER?.trim().toLowerCase();
  if (provider === "highlightly") return highlightly();
  return provider === "espn" ? createEspnApi() : createMockApiFootball(anchor);
}
