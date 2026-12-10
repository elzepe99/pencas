import type { FootballApi } from "./client";
import type { ApiFixture, ApiLeague, ApiTeamRef } from "./types";

// Datos públicos que usa la web de ESPN: gratis y sin key, pero sin documentación ni garantías.
// Un request trae el año entero de un torneo. Se convierte a la forma de API-Football para
// reusar el mapeo, el merge y los tests de la sync.
const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const REGULATION_SECONDS = 90 * 60; // el descuento viene topeado en 5400 ("90'+7'")

/** Competiciones disponibles. Para sumar otra alcanza con su id y slug de ESPN (torneos dentro de un año calendario). */
export const ESPN_LEAGUES = [
  { id: 783, slug: "conmebol.libertadores", name: "Copa Libertadores", country: "Sudamérica" },
  { id: 5454, slug: "conmebol.sudamericana", name: "Copa Sudamericana", country: "Sudamérica" },
  { id: 680, slug: "uru.1", name: "Campeonato Uruguayo", country: "Uruguay" },
] as const;

export interface EspnCompetitor {
  homeAway: "home" | "away";
  score?: string;
  team: { id: string; displayName: string; logo?: string };
}

export interface EspnEvent {
  id: string;
  date: string;
  season: { year: number; slug?: string };
  status: { clock?: number; period?: number; type: { name: string; state: "pre" | "in" | "post"; completed?: boolean } };
  competitions: {
    /** false = la hora es de relleno. */
    timeValid?: boolean;
    competitors: EspnCompetitor[];
    details?: { scoringPlay?: boolean; shootout?: boolean; clock?: { value?: number }; team?: { id: string } }[];
  }[];
}

const STATUS: Record<string, string> = {
  STATUS_SCHEDULED: "NS", STATUS_TBD: "TBD",
  STATUS_FIRST_HALF: "1H", STATUS_HALFTIME: "HT", STATUS_SECOND_HALF: "2H",
  STATUS_FULL_TIME: "FT", STATUS_FINAL_AET: "AET", STATUS_FINAL_PEN: "PEN", STATUS_SHOOTOUT: "P",
  STATUS_POSTPONED: "PST", STATUS_CANCELED: "CANC", STATUS_ABANDONED: "ABD", STATUS_FORFEIT: "AWD",
};

/** Estado de ESPN → código corto de API-Football. Los que no conocemos se deducen de state y period. */
export function espnStatus(s: EspnEvent["status"]): string {
  const known = STATUS[s.type.name];
  if (known) return known;
  const period = s.period ?? 0;
  if (s.type.state === "pre") return "NS";
  if (s.type.state === "in") return period >= 5 ? "P" : period > 2 ? "ET" : "2H";
  if (!s.type.completed) return "ABD";
  return period >= 5 ? "PEN" : period > 2 ? "AET" : "FT";
}

/** Cruces sin definir: ESPN pone equipos ficticios ("Quarterfinal 1 Winner", "TBD"). Id 0 = sin equipo. */
function teamRef(c: EspnCompetitor | undefined): ApiTeamRef {
  const id = Number(c?.team.id);
  const name = c?.team.displayName?.trim() ?? "";
  const placeholder = !Number.isInteger(id) || id <= 0 || !name || /\b(TBD|TBC|winners?|losers?|runners?-up)\b|\bplace\b/i.test(name);
  return placeholder ? { id: 0, name: "" } : { id, name, logo: c!.team.logo ?? null };
}

const ROUNDS: Record<string, string> = {
  "first-stage": "1st Round", "second-stage": "2nd Round", "third-stage": "3rd Round",
  "group-stage": "Group Stage - 1", "knockout-round-playoffs": "Knockout Round Play-offs",
  "round-of-32": "Round of 32", "round-of-16": "Round of 16", quarterfinals: "Quarter-finals", semifinals: "Semi-finals", final: "Final",
  "intermedio-final": "Final del Intermedio",
  "championship-playoff-semifinal": "Semifinal del campeonato", "championship-playoff-finals": "Final del campeonato",
};
const LEAGUE_STAGES: Record<string, string> = { "torneo-apertura": "Apertura", "torneo-intermedio": "Intermedio", "torneo-clausura": "Clausura" };

/**
 * ESPN no dice el número de fecha del Uruguayo: se deduce contando los partidos de cada equipo en orden.
 * Si hay postergados puede quedar corrido, pero la fase solo se guarda al crear el partido.
 */
function roundsFor(events: EspnEvent[]): Map<string, string> {
  const out = new Map<string, string>();
  const played = new Map<string, number>();
  for (const e of [...events].sort((a, b) => Date.parse(a.date) - Date.parse(b.date))) {
    const slug = e.season.slug ?? "";
    const stage = LEAGUE_STAGES[slug];
    if (!stage) {
      const words = slug.replace(/-/g, " ").trim();
      out.set(e.id, ROUNDS[slug] ?? (words ? (words[0].toUpperCase() + words.slice(1)).slice(0, 60) : "Partidos"));
      continue;
    }
    const keys = e.competitions[0].competitors.map((c) => `${slug}|${c.team.id}`);
    for (const k of keys) played.set(k, (played.get(k) ?? 0) + 1);
    out.set(e.id, `${stage} - ${Math.max(...keys.map((k) => played.get(k)!))}`);
  }
  return out;
}

function toFixture(e: EspnEvent, league: number, round: string): ApiFixture {
  const comp = e.competitions[0];
  const home = comp.competitors.find((c) => c.homeAway === "home");
  const away = comp.competitors.find((c) => c.homeAway === "away");
  const short = espnStatus(e.status);
  const num = (c: EspnCompetitor | undefined) => (c?.score != null && /^\d+$/.test(c.score) ? Number(c.score) : null);
  const goals = { home: num(home), away: num(away) };

  let fulltime: { home: number | null; away: number | null } = goals;
  if (["ET", "P", "AET", "PEN"].includes(short)) {
    // El marcador incluye el alargue: se descuentan los goles posteriores a los 90'.
    const plays = (comp.details ?? []).filter((d) => d.scoringPlay && !d.shootout);
    const count = (c: EspnCompetitor | undefined, late: boolean) =>
      plays.filter((d) => d.team?.id === c?.team.id && (!late || (d.clock?.value ?? 0) > REGULATION_SECONDS)).length;
    const complete = count(home, false) === goals.home && count(away, false) === goals.away;
    // Sin el detalle de goles no se puede saber: queda sin resultado y el panel le pide al admin que lo cargue.
    fulltime = complete ? { home: goals.home! - count(home, true), away: goals.away! - count(away, true) } : { home: null, away: null };
  }
  return {
    fixture: { id: Number(e.id), date: e.date, timeTbc: comp.timeValid === false, status: { short, elapsed: e.status.type.state === "in" ? Math.floor((e.status.clock ?? 0) / 60) : null } },
    league: { id: league, season: e.season.year, round },
    teams: { home: teamRef(home), away: teamRef(away) },
    goals,
    score: { fulltime },
  };
}

export function espnToFixtures(events: EspnEvent[], league: number, season: number): ApiFixture[] {
  const valid = events.filter((e) => e.season?.year === season && e.competitions?.[0]?.competitors?.length === 2);
  const rounds = roundsFor(valid);
  return valid.map((e) => toFixture(e, league, rounds.get(e.id)!));
}

export function createEspnApi(fetchImpl: typeof fetch = fetch): FootballApi {
  return {
    mode: "espn",
    async fixturesBySeason(league, season) {
      const l = ESPN_LEAGUES.find((x) => x.id === league);
      if (!l) throw new Error(`ESPN: no conocemos la liga ${league}`);
      const res = await fetchImpl(`${BASE}/${l.slug}/scoreboard?dates=${season}&limit=1000`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`ESPN respondió ${res.status}. Probá de nuevo en un rato o cargá los resultados a mano.`);
      const body = (await res.json()) as { events?: EspnEvent[] };
      if (!Array.isArray(body.events)) throw new Error("ESPN cambió el formato de los datos. Cargá los resultados a mano mientras se corrige.");
      return espnToFixtures(body.events, league, season);
    },
    async fixturesByIds() {
      throw new Error("ESPN se actualiza a pedido y por torneo completo.");
    },
    async searchLeagues(q) {
      const needle = q.trim().toLowerCase();
      const year = new Date().getFullYear();
      return ESPN_LEAGUES.filter((l) => `${l.name} ${l.country}`.toLowerCase().includes(needle)).map((l): ApiLeague => ({
        league: { id: l.id, name: l.name, type: "league" },
        country: { name: l.country },
        seasons: [year + 1, year, year - 1].map((y) => ({ year: y, start: `${y}-01-01`, end: `${y}-12-31`, current: y === year })),
      }));
    },
  };
}
