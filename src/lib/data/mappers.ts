import type { Match, Team, Tournament } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
export const TEAM_COLS = "id, name, short_name, logo_url, color_primary, color_secondary";
export const TOURNAMENT_COLS =
  "id, name, season, kind, status, source, api_league_id, api_season, has_champion, has_scorer, starts_at, accent_color, auto_sync, last_fixture_sync_at, scorer_suggestions";
export const MATCH_COLS = `id, tournament_id, phase_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, manual_override, api_fixture_id,
  home:teams!matches_home_team_id_fkey(${TEAM_COLS}), away:teams!matches_away_team_id_fkey(${TEAM_COLS})`;

export const toTeam = (r: any): Team | null =>
  r ? { id: r.id, name: r.name, short: r.short_name, logoUrl: r.logo_url, c1: r.color_primary, c2: r.color_secondary } : null;

export const toTournament = (r: any): Tournament => ({
  id: r.id, name: r.name, season: r.season, kind: r.kind, status: r.status, source: r.source,
  apiLeagueId: r.api_league_id, apiSeason: r.api_season, hasChampion: r.has_champion, hasScorer: r.has_scorer,
  startsAt: r.starts_at, accent: r.accent_color, autoSync: r.auto_sync, lastFixtureSyncAt: r.last_fixture_sync_at,
  scorerSuggestions: r.scorer_suggestions ?? [],
});

export const toMatch = (r: any): Match => ({
  id: r.id, tournamentId: r.tournament_id, phaseId: r.phase_id, home: toTeam(r.home), away: toTeam(r.away),
  placeholder: r.placeholder_label, leg: r.leg, kickoffAt: r.kickoff_at, status: r.status,
  result: r.home_goals_90 == null || r.away_goals_90 == null ? null : { home: r.home_goals_90, away: r.away_goals_90 },
  elapsed: r.elapsed, manualOverride: r.manual_override, apiFixtureId: r.api_fixture_id == null ? null : Number(r.api_fixture_id),
});

export const byKickoff = (a: Match, b: Match) => (Date.parse(a.kickoffAt ?? "9999") - Date.parse(b.kickoffAt ?? "9999"));
