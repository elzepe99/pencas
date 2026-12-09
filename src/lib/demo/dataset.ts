// ─── DATOS DE EJEMPLO ────────────────────────────────────────────────────
// Una sola fuente para: supabase/seed.sql (generado), los fixtures mock de API-Football
// y el modo demo en memoria. Los horarios son relativos al momento de cargar el seed
// (offset en minutos), así siempre hay partidos en vivo, abiertos y terminados.
// Equipos, ids de API (900000+) y fixtures (9000000+) son FICTICIOS.

import type { MatchStatus, ScoringConfig, TournamentStatus } from "@/lib/domain/types";

export interface DemoTeam { key: string; name: string; short: string; c1: string; c2: string; apiId: number }
export interface DemoPhase { name: string; order: number; apiRound: string }
export interface DemoTournament {
  key: string; name: string; season: string; kind: "club" | "national"; status: TournamentStatus;
  apiLeagueId: number; apiSeason: number; hasChampion: boolean; hasScorer: boolean; accent: string;
  phases: DemoPhase[]; scorerSuggestions: string[];
}
export interface DemoMatch {
  key: string; t: string; phase: string; home: string | null; away: string | null; placeholder?: string;
  leg?: "Ida" | "Vuelta"; offsetMin: number; status: MatchStatus; result?: [number, number];
  apiFixtureId: number; manual?: boolean;
}
export interface DemoUser { key: string; name: string; username: string; email: string; role: "player" | "admin"; provider: "google" | "password" }
export interface DemoGroup {
  key: string; t: string; name: string; prize: string | null; code: string; scoring: ScoringConfig;
  admin: string; members: string[];
}

const team = (key: string, name: string, short: string, c1: string, c2: string, n: number): DemoTeam => ({ key, name, short, c1, c2, apiId: 900000 + n });

export const TEAMS: DemoTeam[] = [
  team("pen", "Peñarol", "PEÑ", "#f2c230", "#111111", 1),
  team("nac", "Nacional", "NAC", "#f4f4f4", "#1b3a8c", 2),
  team("riv", "River Plate", "RIV", "#f4f4f4", "#c41d27", 3),
  team("boc", "Boca Juniors", "BOC", "#123a8c", "#f2c230", 4),
  team("fla", "Flamengo", "FLA", "#c8102e", "#111111", 5),
  team("pal", "Palmeiras", "PAL", "#0b6b3a", "#ffffff", 6),
  team("rac", "Racing", "RAC", "#6cb4e4", "#0b2340", 7),
  team("ldu", "LDU Quito", "LDU", "#f4f4f4", "#1b2a6b", 8),
  team("bot", "Botafogo", "BOT", "#111111", "#ffffff", 9),
  team("est", "Estudiantes", "EST", "#c41d27", "#ffffff", 10),
  team("oli", "Olimpia", "OLI", "#f4f4f4", "#111111", 11),
  team("ccl", "Colo-Colo", "COL", "#f4f4f4", "#111111", 12),
  team("def", "Defensor Sporting", "DEF", "#5b2a86", "#ffffff", 13),
  team("liv", "Liverpool", "LIV", "#111111", "#4a8af0", 14),
  team("dan", "Danubio", "DAN", "#f4f4f4", "#111111", 15),
  team("wan", "Wanderers", "MW", "#111111", "#ffffff", 16),
  team("cer", "Cerro", "CER", "#6cb4e4", "#c41d27", 17),
  team("bos", "Boston River", "BR", "#0b6b3a", "#ffffff", 18),
  team("lan", "Lanús", "LAN", "#7a1f3d", "#ffffff", 19),
  team("cru", "Cruzeiro", "CRU", "#1b3a8c", "#ffffff", 20),
  team("cor", "Corinthians", "COR", "#f4f4f4", "#111111", 21),
  team("uca", "U. Católica", "UC", "#f4f4f4", "#1b4fb8", 22),
];

export const TOURNAMENTS: DemoTournament[] = [
  {
    key: "lib", name: "Copa Libertadores", season: "2027", kind: "club", status: "live",
    apiLeagueId: 13, apiSeason: 2027, hasChampion: true, hasScorer: true, accent: "#c99a2e",
    phases: [
      { name: "Fase de grupos", order: 10, apiRound: "Group Stage" },
      { name: "Octavos", order: 30, apiRound: "Round of 16" },
      { name: "Cuartos", order: 40, apiRound: "Quarter-finals" },
      { name: "Semis", order: 50, apiRound: "Semi-finals" },
      { name: "Final", order: 60, apiRound: "Final" },
    ],
    scorerSuggestions: ["Maxi Silvera", "Pedro", "Miguel Borja", "Edinson Cavani", "Germán Cano"],
  },
  {
    key: "sud", name: "Copa Sudamericana", season: "2027", kind: "club", status: "live",
    apiLeagueId: 11, apiSeason: 2027, hasChampion: true, hasScorer: true, accent: "#2f9e62",
    phases: [
      { name: "Fase de grupos", order: 10, apiRound: "Group Stage" },
      { name: "Playoffs", order: 20, apiRound: "Knockout Round Play-offs" },
      { name: "Octavos", order: 30, apiRound: "Round of 16" },
      { name: "Cuartos", order: 40, apiRound: "Quarter-finals" },
      { name: "Semis", order: 50, apiRound: "Semi-finals" },
      { name: "Final", order: 60, apiRound: "Final" },
    ],
    scorerSuggestions: ["Facundo Torres", "Luciano Rodríguez", "Gabriel Barbosa"],
  },
  {
    key: "uru", name: "Campeonato Uruguayo", season: "Apertura 2027", kind: "club", status: "upcoming",
    apiLeagueId: 268, apiSeason: 2027, hasChampion: true, hasScorer: true, accent: "#4a80f0",
    phases: [1, 2, 3, 4].map((n) => ({ name: `Apertura · Fecha ${n}`, order: 100 + n, apiRound: `Apertura - ${n}` })),
    scorerSuggestions: ["Maxi Silvera", "Matías Arezo", "Nicolás López"],
  },
];

const H = 60, D = 24 * 60;
let fx = 9000000;
const m = (key: string, t: string, phase: string, home: string | null, away: string | null, offsetMin: number, status: MatchStatus, extra: Partial<DemoMatch> = {}): DemoMatch =>
  ({ key, t, phase, home, away, offsetMin, status, apiFixtureId: ++fx, ...extra });

export const MATCHES: DemoMatch[] = [
  // Libertadores · Octavos (terminados)
  m("o1", "lib", "Octavos", "pen", "ldu", -14 * D, "finished", { leg: "Vuelta", result: [2, 0] }),
  m("o2", "lib", "Octavos", "fla", "est", -14 * D - 150, "finished", { leg: "Vuelta", result: [1, 1] }),
  m("o3", "lib", "Octavos", "nac", "oli", -13 * D, "finished", { leg: "Vuelta", result: [3, 1] }),
  m("o4", "lib", "Octavos", "riv", "ccl", -13 * D - 150, "finished", { leg: "Vuelta", result: [0, 0], manual: true }),
  // Libertadores · Cuartos
  m("l3", "lib", "Cuartos", "boc", "bot", -63, "live", { leg: "Ida", result: [1, 0] }),
  m("l1", "lib", "Cuartos", "pen", "fla", 2 * H + 15, "scheduled", { leg: "Ida" }),
  m("l2", "lib", "Cuartos", "riv", "pal", 4 * H + 45, "scheduled", { leg: "Ida" }),
  m("l4", "lib", "Cuartos", "nac", "rac", D + 2 * H, "scheduled", { leg: "Ida" }),
  m("l6", "lib", "Cuartos", "pal", "riv", 7 * D, "scheduled", { leg: "Vuelta" }),
  m("l5", "lib", "Cuartos", "fla", "pen", 7 * D + 150, "scheduled", { leg: "Vuelta" }),
  // Libertadores · Semis (cruces a definir)
  m("s1", "lib", "Semis", null, null, 21 * D, "scheduled", { leg: "Ida", placeholder: "Ganador PEÑ/FLA vs ganador RIV/PAL" }),
  m("s2", "lib", "Semis", null, null, 22 * D, "scheduled", { leg: "Ida", placeholder: "Ganador BOC/BOT vs ganador NAC/RAC" }),
  // Sudamericana
  m("p1", "sud", "Playoffs", "def", "cer", -13 * D + 60, "finished", { leg: "Vuelta", result: [2, 1] }),
  m("p2", "sud", "Playoffs", "lan", "bos", -13 * D + 210, "finished", { leg: "Vuelta", result: [1, 0] }),
  m("d2", "sud", "Octavos", "liv", "cru", D + 1 * H, "scheduled", { leg: "Ida" }),
  m("d1", "sud", "Octavos", "def", "lan", D + 3 * H + 30, "scheduled", { leg: "Ida" }),
  m("d3", "sud", "Octavos", "cor", "uca", 2 * D + 3 * H, "scheduled", { leg: "Ida" }),
  // Uruguayo · Apertura Fecha 1
  m("u1", "uru", "Apertura · Fecha 1", "pen", "def", 12 * D, "scheduled"),
  m("u2", "uru", "Apertura · Fecha 1", "dan", "wan", 12 * D + 150, "scheduled"),
  m("u3", "uru", "Apertura · Fecha 1", "nac", "liv", 13 * D + 60, "scheduled"),
  m("u4", "uru", "Apertura · Fecha 1", "cer", "bos", 13 * D + 210, "scheduled"),
];

export const USERS: DemoUser[] = [
  { key: "leo", name: "Leo", username: "leo", email: "leo@usuarios.penca.local", role: "admin", provider: "password" },
  { key: "carlos", name: "Carlos M.", username: "carlos", email: "carlos@usuarios.penca.local", role: "player", provider: "password" },
  { key: "sofia", name: "Sofía L.", username: "sofia", email: "sofia@usuarios.penca.local", role: "player", provider: "password" },
  { key: "tomas", name: "Tomás R.", username: "tomas", email: "tomas@usuarios.penca.local", role: "player", provider: "password" },
  { key: "lucia", name: "Lucía P.", username: "lucia", email: "lucia@usuarios.penca.local", role: "player", provider: "password" },
  { key: "mama", name: "Mamá", username: "mama", email: "mama@usuarios.penca.local", role: "player", provider: "password" },
  { key: "papa", name: "Papá", username: "papa", email: "papa@usuarios.penca.local", role: "player", provider: "password" },
  { key: "nico", name: "Nico G.", username: "nico", email: "nico@usuarios.penca.local", role: "player", provider: "password" },
  { key: "ramiro", name: "Ramiro S.", username: "ramiro", email: "ramiro@usuarios.penca.local", role: "player", provider: "password" },
];

/** Contraseña de todos los usuarios de ejemplo. Cambiala después del primer login. */
export const DEMO_PASSWORD = "penca-2027";

export const GROUPS: DemoGroup[] = [
  { key: "trabajo", t: "lib", name: "Amigos del trabajo", prize: "El último de la tabla paga el asado.", code: "AMIG-24",
    scoring: { exact: 3, outcome: 1, champion: 10, scorer: 5 }, admin: "carlos", members: ["carlos", "sofia", "leo", "tomas", "lucia"] },
  { key: "familia", t: "lib", name: "La familia", prize: "El ganador elige restaurante y los demás invitan.", code: "FAMI-28",
    scoring: { exact: 5, outcome: 2, champion: 10, scorer: 5 }, admin: "leo", members: ["leo", "mama", "papa"] },
  { key: "f5", t: "uru", name: "Los del fútbol 5", prize: "Pozo entre todos: 70 % al primero y 30 % al segundo.", code: "FUTB-57",
    scoring: { exact: 3, outcome: 1, champion: 8, scorer: 5 }, admin: "leo", members: ["leo", "nico", "tomas"] },
  { key: "uni", t: "sud", name: "Liga universitaria", prize: null, code: "UNIV-27",
    scoring: { exact: 3, outcome: 1, champion: 10, scorer: 5 }, admin: "ramiro", members: ["ramiro", "leo", "lucia", "sofia"] },
];

/** Pronósticos de Leo (iguales al prototipo). */
const LEO: Record<string, [number, number]> = {
  l1: [1, 1], l3: [2, 0], o1: [2, 0], o2: [2, 1], o3: [1, 1], o4: [1, 0], u1: [2, 1], d1: [1, 0], p1: [2, 1], p2: [0, 0],
};

/** Generador determinístico para los pronósticos de los demás. */
function rnd(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 1000) / 1000;
}

export function demoPredictions(): { user: string; match: string; home: number; away: number }[] {
  const out: { user: string; match: string; home: number; away: number }[] = [];
  for (const [match, [home, away]] of Object.entries(LEO)) out.push({ user: "leo", match, home, away });
  for (const u of USERS) {
    if (u.key === "leo") continue;
    for (const mt of MATCHES) {
      if (!mt.home || !mt.away) continue;
      if (mt.status === "scheduled" && mt.offsetMin > 3 * D) continue; // los lejanos todavía no
      const r = rnd(u.key + mt.key);
      if (r() < 0.15) continue; // alguno se olvida
      out.push({ user: u.key, match: mt.key, home: Math.floor(r() * 4), away: Math.floor(r() * 3) });
    }
  }
  return out;
}

export const SPECIALS: { user: string; t: string; champion: string; scorer: string }[] = [
  { user: "leo", t: "lib", champion: "pen", scorer: "Maxi Silvera" },
  { user: "carlos", t: "lib", champion: "fla", scorer: "Pedro" },
  { user: "sofia", t: "lib", champion: "riv", scorer: "Miguel Borja" },
  { user: "mama", t: "lib", champion: "pen", scorer: "Maxi Silvera" },
  { user: "leo", t: "sud", champion: "def", scorer: "Facundo Torres" },
  { user: "ramiro", t: "sud", champion: "cru", scorer: "Gabriel Barbosa" },
];
