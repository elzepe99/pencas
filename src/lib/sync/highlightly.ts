import type { FootballApi, KnownMatch } from "./client";
import type { ApiFixture, ApiLeague } from "./types";
import { createEspnApi } from "./espn";

// Highlightly: API con plan gratis (100 consultas por día). Trae la temporada de a 100 partidos.
// Se convierte a la forma de API-Football para reusar el mapeo, el merge y los tests de la sync.
const BASE = "https://soccer.highlightly.net";
const PAGE = 100;
/** Consultas de detalle (goles con minuto) como máximo por torneo, y las que se dejan sin usar del cupo diario. */
const MAX_DETAILS = 25;
const KEEP_FREE = 15;
const DETAIL_BATCH = 5;

type CompetitionKind = "cup" | "uruguay";

/** Competiciones disponibles. `espnId` es la misma competición en ESPN, que se usa de respaldo. */
export const HIGHLIGHTLY_LEAGUES: readonly { id: number; espnId: number; name: string; country: string; kind: CompetitionKind }[] = [
  { id: 11847, espnId: 783, name: "Copa Libertadores", country: "Sudamérica", kind: "cup" },
  { id: 10145, espnId: 5454, name: "Copa Sudamericana", country: "Sudamérica", kind: "cup" },
  // Figura como "Primera División - Apertura", pero trae el año entero (Apertura, Intermedio, Clausura y finales).
  { id: 228852, espnId: 680, name: "Campeonato Uruguayo", country: "Uruguay", kind: "uruguay" },
];

export interface HlMatch {
  id: number;
  round: string | null;
  date: string;
  league: { id: number; season: number };
  homeTeam: { id: number; name: string; logo?: string | null } | null;
  awayTeam: { id: number; name: string; logo?: string | null } | null;
  state: { description: string; clock?: number | null; score?: { current?: string | null; penalties?: string | null } | null };
}

export interface HlEvent { type: string; time: string | number; team?: { id: number; name?: string } | null }

type Goals = { home: number; away: number };

const STATUS: Record<string, string> = {
  "to be announced": "TBD", "not started": "NS", "first half": "1H", "half time": "HT", "second half": "2H", "in progress": "LIVE",
  "extra time": "ET", "break time": "BT", penalties: "P", suspended: "SUSP", interrupted: "INT",
  finished: "FT", "finished after extra time": "AET", "finished after penalties": "PEN",
  postponed: "PST", cancelled: "CANC", abandoned: "ABD", awarded: "AWD",
};

/** null = estado que no conocemos: ese partido no se toca. */
export const highlightlyStatus = (description: string): string | null => STATUS[description.trim().toLowerCase()] ?? null;

export function parseScore(s: string | null | undefined): Goals | null {
  const m = s?.match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
  return m ? { home: Number(m[1]), away: Number(m[2]) } : null;
}

const same = (a: Goals, b: { home: number | null; away: number | null }) => a.home === b.home && a.away === b.away;

/**
 * Resultado a los 90' según los goles con su minuto, o null si no cierran con el marcador.
 * - El marcador incluye el alargue: se descuentan los goles posteriores al 90'.
 * - En los definidos por penales, la tanda viene mezclada como "Penalty" después del 90': no cuenta.
 * - A veces el marcador viene con local y visitante al revés; mandan los goles, que dicen de qué equipo son.
 */
export function goalsFromEvents(m: HlMatch, short: string, events: HlEvent[]): Goals | null {
  const score = parseScore(m.state.score?.current);
  if (!score) return null;
  const at90: Goals = { home: 0, away: 0 };
  const total: Goals = { home: 0, away: 0 };
  for (const e of events) {
    if (e.type !== "Goal" && e.type !== "Own Goal" && e.type !== "Penalty") continue;
    const side = e.team?.id === m.homeTeam?.id ? "home" : e.team?.id === m.awayTeam?.id ? "away" : null;
    const minute = parseInt(String(e.time), 10); // "90+7" → 90
    if (!side || !Number.isFinite(minute)) return null;
    const late = minute > 90;
    if (late && short === "PEN" && e.type === "Penalty") continue;
    total[side]++;
    if (!late) at90[side]++;
  }
  return same(total, score) || same(total, { home: score.away, away: score.home }) ? at90 : null;
}

/** Nombre de la ronda en la forma que entiende phaseNameFromRound. */
export function highlightlyRound(round: string | null, date: string, kind: CompetitionKind): string {
  const r = (round ?? "").trim();
  let m: RegExpMatchArray | null;
  if (kind === "uruguay") {
    if ((m = r.match(/^Regular Season\s*-\s*(\d+)$/i))) return `Apertura - ${m[1]}`;
    if (/^Torneo Intermedio\s*-\s*Final$/i.test(r)) return "Final del Intermedio";
    if ((m = r.match(/^Torneo Intermedio\s*-\s*(\d+)$/i))) return `Intermedio - ${m[1]}`;
    if (/^Semi-?finals?$/i.test(r)) return "Semifinal del campeonato";
    if (/^Finals?$/i.test(r)) return "Final del campeonato";
  } else {
    if ((m = r.match(/^Qualification Round (\d)$/i))) return `${m[1]}${["", "st", "nd", "rd"][Number(m[1])] ?? "th"} Round`;
    // La tercera fase previa (marzo) viene como "Final". La final de verdad se juega a fin de año.
    if (/^Final$/i.test(r) && new Date(date).getUTCMonth() < 6) return "3rd Round";
    if (/^Round of 32$/i.test(r)) return "Knockout Round Play-offs";
  }
  return r.slice(0, 60) || "Partidos";
}

const WEEK_MS = 7 * 24 * 3600 * 1000;

/**
 * Partidos con hora sin confirmar. Highlightly no los marca: pone toda la fecha a la misma hora.
 * A menos de una semana se confía en el horario (hay fechas que de verdad se juegan todas juntas).
 */
export function unconfirmedTimes(matches: HlMatch[], now: Date): Set<number> {
  const out = new Set<number>();
  const rounds = new Map<string, HlMatch[]>();
  for (const m of matches) {
    const short = highlightlyStatus(m.state.description);
    if (short === "TBD") out.add(m.id);
    if (short === "NS") rounds.set(m.round ?? "", [...(rounds.get(m.round ?? "") ?? []), m]);
  }
  for (const list of rounds.values()) {
    const slots = new Map<string, HlMatch[]>();
    for (const m of list) slots.set(m.date, [...(slots.get(m.date) ?? []), m]);
    for (const [date, slot] of slots) {
      if (slot.length >= 6 && slot.length >= list.length * 0.75 && Date.parse(date) - now.getTime() > WEEK_MS) for (const m of slot) out.add(m.id);
    }
  }
  return out;
}

/** Equipos que en Highlightly figuran con un nombre viejo, abreviado o distinto al que usamos acá. */
const RENAMED: Record<string, string> = {
  "Real Esppor Club": "Deportivo La Guaira", "Club Nacional": "Nacional", "Peñarol Montevideo": "Peñarol", "Atletico Torque": "Montevideo City Torque",
  "Central Espanol": "Central Español", "Albion FC": "Albion", "Racing Club de Montevideo": "Racing de Montevideo", "Independ. Rivadavia": "Independiente Rivadavia",
  "A. Italiano": "Audax Italiano", "Independiente Medellin": "Independiente Medellín", "America de Cali": "América de Cali", "Atletico-MG": "Atlético Mineiro",
  Gremio: "Grêmio", "Vasco DA Gama": "Vasco da Gama",
};

const teamRef = (t: HlMatch["homeTeam"]) =>
  t && t.id > 0 && t.name?.trim() && !/\b(TBD|TBC|winners?|losers?)\b/i.test(t.name) ? { id: t.id, name: RENAMED[t.name.trim()] ?? t.name.trim(), logo: t.logo ?? null } : { id: 0, name: "" };

/**
 * `verified`: resultado a los 90' confirmado con el detalle de goles (null = se pidió y no cerraba).
 * `known`: lo que ya hay en la base, para no reemplazar un resultado por uno sin confirmar.
 */
export function highlightlyToFixtures(matches: HlMatch[], league: number, opts: { now: Date; verified?: Map<number, Goals | null>; known?: Map<number, KnownMatch> }): ApiFixture[] {
  const kind = HIGHLIGHTLY_LEAGUES.find((l) => l.id === league)?.kind ?? "cup";
  const tbc = unconfirmedTimes(matches, opts.now);
  return matches.flatMap((m): ApiFixture[] => {
    const short = highlightlyStatus(m.state.description);
    if (!short || Number.isNaN(Date.parse(m.date))) return [];
    const goals = parseScore(m.state.score?.current) ?? { home: null, away: null };
    let fulltime: { home: number | null; away: number | null } = goals;
    if (["ET", "P", "AET", "PEN"].includes(short)) fulltime = same({ home: 0, away: 0 }, goals) ? goals : { home: null, away: null };
    const stored = opts.known?.get(m.id);
    const verified = opts.verified?.get(m.id);
    if (verified) fulltime = verified;
    // Ya había resultado y este no se pudo confirmar: queda el que estaba.
    else if (isFinal(short) && stored?.status === "finished" && stored.home != null) fulltime = { home: stored.home, away: stored.away };
    return [{
      fixture: { id: m.id, date: m.date, timeTbc: tbc.has(m.id), status: { short, elapsed: m.state.clock ?? null } },
      league: { id: league, season: m.league.season, round: highlightlyRound(m.round, m.date, kind) },
      teams: { home: teamRef(m.homeTeam), away: teamRef(m.awayTeam) },
      goals,
      score: { fulltime },
    }];
  });
}

const isFinal = (short: string | null) => short === "FT" || short === "AET" || short === "PEN";

/** De qué partidos conviene pedir el detalle: los que traen un resultado nuevo o distinto, y los que pasaron de los 90'. */
export function needsDetail(m: HlMatch, known: Map<number, KnownMatch>): boolean {
  const short = highlightlyStatus(m.state.description);
  const score = parseScore(m.state.score?.current);
  if (!isFinal(short) || !score) return false;
  const stored = known.get(m.id);
  if (stored?.manualOverride) return false;
  if (stored?.status === "finished" && stored.home != null) return !same(score, stored);
  if (score.home === 0 && score.away === 0) return false;
  return short !== "FT" || !!stored; // al importar un torneo ya jugado no se revisan todos
}

export class HighlightlyError extends Error {}

export function createHighlightlyApi(key: string | undefined, fetchImpl: typeof fetch = fetch): FootballApi {
  let used = 0;
  let remaining = Infinity;

  async function get<T>(path: string): Promise<T> {
    if (!key) throw new HighlightlyError("Falta HIGHLIGHTLY_API_KEY en el servidor");
    used++;
    let res: Response;
    try {
      res = await fetchImpl(`${BASE}${path}`, { headers: { "x-rapidapi-key": key }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
    } catch {
      throw new HighlightlyError("Highlightly no respondió");
    }
    const left = res.headers.get("x-ratelimit-requests-remaining");
    if (left != null && left !== "" && Number.isFinite(Number(left))) remaining = Number(left);
    if (res.status === 429) throw new HighlightlyError("Se acabaron las consultas gratis de hoy en Highlightly");
    if (res.status === 401 || res.status === 403) throw new HighlightlyError("Highlightly rechazó la clave");
    if (!res.ok) throw new HighlightlyError(`Highlightly respondió ${res.status}`);
    return (await res.json().catch(() => { throw new HighlightlyError("Highlightly cambió el formato de los datos"); })) as T;
  }

  return {
    mode: "highlightly",
    requestsUsed: () => used,
    async fixturesBySeason(league, season, known = new Map()) {
      const matches = new Map<number, HlMatch>();
      for (let offset = 0, total = 1; offset < total; offset += PAGE) {
        const body = await get<{ data?: HlMatch[]; pagination?: { totalCount?: number } }>(`/matches?leagueId=${league}&season=${season}&limit=${PAGE}&offset=${offset}`);
        if (!Array.isArray(body.data) || typeof body.pagination?.totalCount !== "number") throw new HighlightlyError("Highlightly cambió el formato de los datos");
        total = body.pagination.totalCount;
        for (const m of body.data) matches.set(m.id, m);
        if (!body.data.length) break;
      }
      if (!matches.size && known.size) throw new HighlightlyError("Highlightly no devolvió partidos");

      const list = [...matches.values()];
      const verified = new Map<number, Goals | null>();
      const pending = list.filter((m) => needsDetail(m, known)).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, MAX_DETAILS);
      for (let i = 0; i < pending.length && remaining - DETAIL_BATCH >= KEEP_FREE; i += DETAIL_BATCH) {
        const batch = pending.slice(i, i + DETAIL_BATCH);
        // Si falla un detalle no se pierde la actualización: ese partido queda sin confirmar.
        const details = await Promise.allSettled(batch.map((m) => get<{ events?: HlEvent[] } | { events?: HlEvent[] }[]>(`/matches/${m.id}`)));
        details.forEach((d, j) => {
          const detail = d.status === "fulfilled" ? [d.value].flat()[0] : null;
          const m = batch[j];
          if (detail) verified.set(m.id, goalsFromEvents(m, highlightlyStatus(m.state.description)!, detail.events ?? []));
        });
      }
      // Si el detalle vino incompleto y el partido terminó en los 90', vale el marcador.
      for (const m of pending) {
        if (verified.get(m.id) === null && highlightlyStatus(m.state.description) === "FT") verified.set(m.id, parseScore(m.state.score?.current));
      }
      return highlightlyToFixtures(list, league, { now: new Date(), verified, known });
    },
    async fixturesByIds() {
      throw new Error("Highlightly se actualiza a pedido y por torneo completo.");
    },
    // La lista es fija: buscar no gasta consultas.
    async searchLeagues(q) {
      const needle = q.trim().toLowerCase();
      const year = new Date().getFullYear();
      return HIGHLIGHTLY_LEAGUES.filter((l) => `${l.name} ${l.country}`.toLowerCase().includes(needle)).map((l): ApiLeague => ({
        league: { id: l.id, name: l.name, type: "league" },
        country: { name: l.country },
        seasons: [year + 1, year, year - 1].map((y) => ({ year: y, start: `${y}-01-01`, end: `${y}-12-31`, current: y === year })),
      }));
    },
    backup: {
      name: "ESPN",
      fixturesBySeason(league, season) {
        const l = HIGHLIGHTLY_LEAGUES.find((x) => x.id === league);
        if (!l) throw new Error("esta competición no tiene respaldo");
        return createEspnApi(fetchImpl).fixturesBySeason(l.espnId, season);
      },
    },
  };
}
