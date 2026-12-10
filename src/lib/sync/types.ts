// Forma (parcial) de la respuesta de API-Football v3 que usamos.
// https://www.api-football.com/documentation-v3#tag/Fixtures

export interface ApiTeamRef {
  id: number;
  name: string;
  logo?: string | null;
}

export interface ApiFixture {
  fixture: {
    id: number;
    date: string; // ISO con offset
    timestamp?: number;
    /** La fuente avisó que la hora no está confirmada (o se deduce). */
    timeTbc?: boolean;
    status: { long?: string; short: string; elapsed?: number | null };
  };
  league: { id: number; season: number; round: string; name?: string };
  teams: { home: ApiTeamRef; away: ApiTeamRef };
  goals: { home: number | null; away: number | null };
  score: {
    halftime?: { home: number | null; away: number | null };
    fulltime: { home: number | null; away: number | null };
    extratime?: { home: number | null; away: number | null };
    penalty?: { home: number | null; away: number | null };
  };
}

export interface ApiEnvelope<T> {
  get?: string;
  parameters?: Record<string, string>;
  errors: unknown;
  results: number;
  response: T[];
}

export interface ApiLeague {
  league: { id: number; name: string; type: string; logo?: string };
  country: { name: string; code?: string | null };
  seasons: { year: number; start: string; end: string; current: boolean; coverage?: { fixtures?: { events?: boolean } } }[];
}
