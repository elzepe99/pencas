/* eslint-disable @typescript-eslint/no-explicit-any */
// Genera supabase/seed.sql y los fixtures mock de API-Football a partir de src/lib/demo/dataset.ts.
// Uso: npx tsx scripts/gen-seed.ts
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DEMO_PASSWORD, GROUPS, MATCHES, SPECIALS, TEAMS, TOURNAMENTS, USERS, demoPredictions } from "../src/lib/demo/dataset";
import { demoUuid } from "../src/lib/demo/ids";

const root = path.resolve(__dirname, "..");
const q = (s: string | null | undefined) => (s == null ? "null" : `'${s.replace(/'/g, "''")}'`);
const id = (kind: string, key: string) => `'${demoUuid(kind, key)}'`;
const at = (min: number) => `now() + interval '${min} minutes'`;

const out: string[] = [];
const w = (s = "") => out.push(s);

w("-- ════════════════════════════════════════════════════════════════════════");
w("-- Seed de ejemplo · GENERADO por scripts/gen-seed.ts (no editar a mano)");
w("-- 3 torneos, equipos y partidos FICTICIOS (ids de API 900000+ / 9000000+),");
w("-- usuarios de ejemplo y Leo como admin global.");
w(`-- Contraseña de todos los usuarios de ejemplo: ${DEMO_PASSWORD} (cambiala).`);
w("-- Los horarios son relativos a now(): siempre hay partidos en vivo, abiertos y terminados.");
w("-- ════════════════════════════════════════════════════════════════════════");
w();
w("insert into public.app_settings (key, value) values ('demo_anchor', to_jsonb(now())) on conflict (key) do update set value = excluded.value;");
w();
w("-- Usuarios (Supabase Auth + perfil vía trigger handle_new_user)");
for (const u of USERS) {
  const uid = demoUuid("user", u.key);
  w(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '${uid}', 'authenticated', 'authenticated', ${q(u.email)}, extensions.crypt(${q(DEMO_PASSWORD)}, extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', ${q(JSON.stringify({ name: u.name, username: u.username }))}, now(), now(), '', '', '', '');`);
  w(`insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('${demoUuid("identity", u.key)}', '${uid}', '${uid}', ${q(JSON.stringify({ sub: uid, email: u.email, email_verified: true }))}, 'email', now(), now(), now());`);
}
w(`update public.profiles set role = 'admin' where id = ${id("user", "leo")};`);
w();
w("-- Equipos");
for (const t of TEAMS) {
  w(`insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values (${id("team", t.key)}, ${q(t.name)}, ${q(t.short)}, ${t.apiId}, ${q(t.c1)}, ${q(t.c2)});`);
}
w();
w("-- Torneos y fases");
for (const t of TOURNAMENTS) {
  w(`insert into public.tournaments (id, name, season, kind, status, source, api_league_id, api_season, has_champion, has_scorer, accent_color, scorer_suggestions, last_fixture_sync_at)
values (${id("tournament", t.key)}, ${q(t.name)}, ${q(t.season)}, '${t.kind}', '${t.status}', 'api', ${t.apiLeagueId}, ${t.apiSeason}, ${t.hasChampion}, ${t.hasScorer}, ${q(t.accent)}, array[${t.scorerSuggestions.map(q).join(", ")}]::text[], now());`);
  for (const p of t.phases) {
    w(`insert into public.phases (id, tournament_id, name, sort_order, api_round) values (${id("phase", `${t.key}:${p.name}`)}, ${id("tournament", t.key)}, ${q(p.name)}, ${p.order}, ${q(p.apiRound)});`);
  }
}
w();
w("-- Partidos (los dos últimos octavos de Libertadores entran 'en vivo' y se cierran al final, para que la tabla tenga movimiento)");
const lateFinish = new Set(["o3", "o4"]);
for (const m of MATCHES) {
  const status = lateFinish.has(m.key) ? "live" : m.status;
  const goals = m.result ? `${m.result[0]}, ${m.result[1]}` : "null, null";
  w(`insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values (${id("match", m.key)}, ${id("tournament", m.t)}, ${id("phase", `${m.t}:${m.phase}`)}, ${m.home ? id("team", m.home) : "null"}, ${m.away ? id("team", m.away) : "null"}, ${q(m.placeholder)}, ${q(m.leg)}, ${at(m.offsetMin)}, '${status}', ${goals}, ${m.status === "live" ? 63 : "null"}, ${m.apiFixtureId}, ${!!m.manual});`);
}
w();
w("-- Grupos (el trigger agrega al creador como admin) y miembros");
for (const g of GROUPS) {
  w(`insert into public.groups (id, tournament_id, name, prize_description, invite_code, pts_exact, pts_outcome, pts_champion, pts_scorer, created_by)
values (${id("group", g.key)}, ${id("tournament", g.t)}, ${q(g.name)}, ${q(g.prize)}, ${q(g.code)}, ${g.scoring.exact}, ${g.scoring.outcome}, ${g.scoring.champion}, ${g.scoring.scorer}, ${id("user", g.admin)});`);
  for (const mk of g.members) {
    if (mk === g.admin) continue;
    w(`insert into public.memberships (group_id, user_id, role) values (${id("group", g.key)}, ${id("user", mk)}, 'player');`);
  }
}
w();
w("-- Pronósticos");
for (const p of demoPredictions()) {
  w(`insert into public.predictions (user_id, match_id, home_goals, away_goals) values (${id("user", p.user)}, ${id("match", p.match)}, ${p.home}, ${p.away});`);
}
w();
w("-- Campeón y goleador");
for (const s of SPECIALS) {
  w(`insert into public.special_predictions (user_id, tournament_id, champion_team_id, scorer_name) values (${id("user", s.user)}, ${id("tournament", s.t)}, ${id("team", s.champion)}, ${q(s.scorer)});`);
}
w();
w("-- Tablas: primer cálculo, después terminan los dos octavos pendientes (genera prev_rank)");
w("do $$ begin perform public.recalc_tournament(id) from public.tournaments; end $$;");
for (const k of lateFinish) w(`update public.matches set status = 'finished', elapsed = null where id = ${id("match", k)};`);
w();
writeFileSync(path.join(root, "supabase/seed.sql"), out.join("\n"));

// ─── Mocks de API-Football ──────────────────────────────────────────────
const ANCHOR = Date.parse("2027-01-01T00:00:00Z");
const iso = (min: number) => new Date(ANCHOR + min * 60000).toISOString().replace(".000Z", "+00:00");
const teamRef = (key: string | null) => {
  const t = TEAMS.find((x) => x.key === key);
  return t ? { id: t.apiId, name: t.name, logo: null } : { id: null, name: null, logo: null };
};
const short = (s: string) => (s === "finished" ? "FT" : s === "live" ? "2H" : "NS");

// Cambios que "trae la API" respecto del seed, para ver la sync funcionando:
const tweaks: Record<string, (f: Record<string, unknown>) => void> = {
  // el partido en vivo avanza: 2–0 a los 78'
  l3: (f: any) => { f.fixture.status = { long: "Second Half", short: "2H", elapsed: 78 }; f.goals = { home: 2, away: 0 }; f.score.fulltime = { home: null, away: null }; },
  // cambio de horario: 30 min más tarde
  l2: (f: any) => { f.fixture.date = iso(MATCHES.find((m) => m.key === "l2")!.offsetMin + 30); },
  // la API dice 1–0, pero el admin lo cargó a mano y marcó "no pisar con la API"
  o4: (f: any) => { f.goals = { home: 1, away: 0 }; f.score.fulltime = { home: 1, away: 0 }; },
  // se define el cruce de semis
  s1: (f: any) => { f.teams.home = teamRef("pen"); f.teams.away = teamRef("riv"); },
};

const leaguesDir = path.join(root, "src/lib/sync/mocks");
mkdirSync(leaguesDir, { recursive: true });
for (const t of TOURNAMENTS) {
  const response = MATCHES.filter((m) => m.t === t.key).map((m) => {
    const phase = t.phases.find((p) => p.name === m.phase)!;
    const g = m.result ? { home: m.result[0], away: m.result[1] } : { home: null, away: null };
    const f: Record<string, unknown> = {
      fixture: { id: m.apiFixtureId, date: iso(m.offsetMin), status: { long: "", short: short(m.status), elapsed: m.status === "live" ? 63 : m.status === "finished" ? 90 : null } },
      league: { id: t.apiLeagueId, season: t.apiSeason, name: t.name, round: m.phase.startsWith("Apertura") ? phase.apiRound : phase.apiRound === "Group Stage" ? "Group Stage - 1" : phase.apiRound },
      teams: { home: teamRef(m.home), away: teamRef(m.away) },
      goals: g,
      score: { halftime: { home: null, away: null }, fulltime: m.status === "finished" ? g : { home: null, away: null }, extratime: { home: null, away: null }, penalty: { home: null, away: null } },
    };
    tweaks[m.key]?.(f);
    return f;
  });
  const env = { _comment: "Mock de GET /fixtures. Fechas relativas a _anchor (se corren al ancla del seed).", _anchor: new Date(ANCHOR).toISOString(), get: "fixtures", parameters: { league: String(t.apiLeagueId), season: String(t.apiSeason) }, errors: [], results: response.length, response };
  writeFileSync(path.join(leaguesDir, `fixtures-${t.apiLeagueId}-${t.apiSeason}.json`), JSON.stringify(env, null, 2) + "\n");
}
const leagues = {
  _comment: "Mock de GET /leagues?search=. IDs esperados según el spec; confirmalos con tu key.",
  get: "leagues", errors: [], results: 3,
  response: [
    { league: { id: 13, name: "CONMEBOL Libertadores", type: "Cup" }, country: { name: "World" }, seasons: [{ year: 2026, start: "2026-02-03", end: "2026-11-28", current: false }, { year: 2027, start: "2027-02-02", end: "2027-11-27", current: true }] },
    { league: { id: 11, name: "CONMEBOL Sudamericana", type: "Cup" }, country: { name: "World" }, seasons: [{ year: 2026, start: "2026-03-03", end: "2026-11-21", current: false }, { year: 2027, start: "2027-03-02", end: "2027-11-20", current: true }] },
    { league: { id: 268, name: "Primera División - Apertura", type: "League" }, country: { name: "Uruguay", code: "UY" }, seasons: [{ year: 2026, start: "2026-02-01", end: "2026-12-13", current: false }, { year: 2027, start: "2027-02-06", end: "2027-12-12", current: true }] },
  ],
};
writeFileSync(path.join(leaguesDir, "leagues.json"), JSON.stringify(leagues, null, 2) + "\n");
console.log(`seed.sql: ${out.length} líneas · mocks: ${TOURNAMENTS.length} torneos`);
