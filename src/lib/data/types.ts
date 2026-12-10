import type { GlobalRole, GroupRole, MatchStatus, Score, ScoringConfig, TournamentKind, TournamentSource, TournamentStatus } from "@/lib/domain/types";

export interface Me {
  id: string;
  name: string;
  email: string | null;
  username: string | null;
  role: GlobalRole;
  provider: string;
  theme: "light" | "dark";
  notifyBeforeClose: boolean;
  notifyResults: boolean;
  onboarded: boolean;
}

export interface Tournament {
  id: string;
  name: string;
  season: string;
  kind: TournamentKind;
  status: TournamentStatus;
  source: TournamentSource;
  apiLeagueId: number | null;
  apiSeason: number | null;
  hasChampion: boolean;
  hasScorer: boolean;
  startsAt: string | null;
  accent: string;
  autoSync: boolean;
  lastFixtureSyncAt: string | null;
  scorerSuggestions: string[];
}

export interface Phase { id: string; tournamentId: string; name: string; order: number }

export interface Team { id: string; name: string; short: string; logoUrl: string | null; c1: string; c2: string }

export interface Match {
  id: string;
  tournamentId: string;
  phaseId: string;
  home: Team | null;
  away: Team | null;
  placeholder: string | null;
  leg: "Ida" | "Vuelta" | null;
  kickoffAt: string | null;
  status: MatchStatus;
  result: Score | null;
  elapsed: number | null;
  manualOverride: boolean;
  apiFixtureId: number | null;
}

export interface TournamentBundle {
  tournament: Tournament;
  phases: Phase[];
  matches: Match[];
  teams: Team[];
}

export interface Special { championTeamId: string | null; scorerName: string | null }

export interface TournamentResult { championTeamId: string | null; topScorers: string[]; candidates: { name: string; goals: number; assists: number; minutes: number }[] }

export interface GroupSummary {
  id: string;
  tournamentId: string;
  name: string;
  prize: string | null;
  code: string;
  role: GroupRole;
  members: number;
  myRank: number | null;
  prevRank: number | null;
  myPoints: number;
  leaderName: string | null;
  scoring: ScoringConfig;
}

export interface StandingRowView {
  userId: string;
  name: string;
  points: number;
  exactHits: number;
  outcomeHits: number;
  rank: number;
  prevRank: number | null;
  role: GroupRole;
  isMe: boolean;
}

export interface GroupDetail extends GroupSummary {
  standings: StandingRowView[];
}

export interface MatchPredictionView { userId: string; name: string; home: number; away: number; isMe: boolean }

export interface InvitePreview { groupId: string; groupName: string; tournamentName: string; season: string; members: number }

export interface AdminTournamentRow extends Tournament {
  matchCount: number;
  pendingResults: number;
  overrides: number;
  groupCount: number;
  lastRun: SyncRunView | null;
  failingStreak: number;
}

export interface SyncRunView { kind: string; status: string; startedAt: string; changes: number; error: string | null }

export interface AdminOverview {
  tournaments: AdminTournamentRow[];
  usersCount: number;
  adminsCount: number;
  apiUsageToday: number;
  apiDailyLimit: number;
  apiMode: "live" | "mock" | "espn" | "highlightly";
  recentRuns: (SyncRunView & { tournamentName: string | null })[];
}

export interface AdminUser { id: string; name: string; email: string | null; username: string | null; role: GlobalRole; provider: string; groupsAdmin: number }

export interface LeagueOption { id: number; name: string; country: string; seasons: { year: number; current: boolean }[] }

export interface GroupInput { tournamentId: string; name: string; prize: string | null; scoring: ScoringConfig }

export interface MatchEdit {
  homeGoals: number | null;
  awayGoals: number | null;
  status: MatchStatus;
  manualOverride: boolean;
  kickoffAt?: string | null;
}

export interface NewMatchInput {
  tournamentId: string;
  phaseName: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  placeholder: string | null;
  leg: "Ida" | "Vuelta" | null;
  kickoffAt: string;
}

export interface NewTournamentInput {
  name: string;
  season: string;
  kind: TournamentKind;
  source: TournamentSource;
  apiLeagueId: number | null;
  apiSeason: number | null;
  hasChampion: boolean;
  hasScorer: boolean;
  accent: string;
}
