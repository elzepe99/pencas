import type { Score } from "@/lib/domain/types";
import type { SyncSummary } from "@/lib/sync/runner";
import type { PushSubscriptionRecord } from "@/lib/push/runner";
import type {
  AdminOverview, AdminUser, GroupDetail, GroupInput, GroupSummary, InvitePreview, LeagueOption, Match, MatchEdit, MatchPredictionView,
  Me, NewMatchInput, NewTournamentInput, Special, Team, Tournament, TournamentBundle, TournamentResult,
} from "./types";

export class RepoError extends Error {
  constructor(message: string, readonly code: "forbidden" | "not_found" | "closed" | "invalid" | "unknown" = "unknown") {
    super(message);
  }
}

/** Acceso a datos. Implementaciones: Supabase (real, con RLS) y demo (en memoria). */
export interface Repo {
  readonly kind: "supabase" | "demo";
  getMe(): Promise<Me | null>;
  updateProfile(patch: Partial<Pick<Me, "name" | "theme" | "notifyBeforeClose" | "notifyResults" | "onboarded">>): Promise<void>;
  /** Push: alta (o reasignación al usuario actual) de la suscripción de este navegador. */
  savePushSubscription(sub: PushSubscriptionRecord & { userAgent: string | null }): Promise<void>;
  deletePushSubscription(endpoint: string): Promise<void>;
  myPushSubscriptions(): Promise<PushSubscriptionRecord[]>;

  listTournaments(): Promise<Tournament[]>;
  getTournamentBundle(tournamentId: string): Promise<TournamentBundle | null>;
  getMatch(matchId: string): Promise<{ match: Match; tournament: Tournament; phaseName: string } | null>;
  getMyPredictions(tournamentId: string): Promise<Record<string, Score>>;
  savePredictions(items: { matchId: string; home: number; away: number }[]): Promise<{ saved: string[]; closed: string[]; invalid: string[] }>;
  getMatchPredictions(matchId: string): Promise<MatchPredictionView[]>;
  getMySpecial(tournamentId: string): Promise<Special | null>;
  saveSpecial(tournamentId: string, championTeamId: string | null, scorerName: string | null): Promise<void>;
  getTournamentResult(tournamentId: string): Promise<TournamentResult | null>;

  listMyGroups(): Promise<GroupSummary[]>;
  getGroup(groupId: string): Promise<GroupDetail | null>;
  createGroup(input: GroupInput): Promise<string>;
  updateGroup(groupId: string, input: Omit<GroupInput, "tournamentId">): Promise<void>;
  deleteGroup(groupId: string): Promise<void>;
  removeMember(groupId: string, userId: string): Promise<void>;
  regenerateCode(groupId: string): Promise<string>;
  joinGroup(code: string): Promise<string>;
  previewInvite(code: string): Promise<InvitePreview | null>;

  // Admin global
  adminOverview(): Promise<AdminOverview>;
  createTournament(input: NewTournamentInput): Promise<string>;
  updateTournament(tournamentId: string, patch: Partial<Pick<Tournament, "autoSync" | "status" | "hasChampion" | "hasScorer" | "scorerSuggestions">>): Promise<void>;
  /** Borra el torneo con sus partidos y pronósticos. Falla si hay grupos que lo juegan. */
  deleteTournament(tournamentId: string): Promise<void>;
  addPhase(tournamentId: string, name: string): Promise<void>;
  editMatch(matchId: string, edit: MatchEdit): Promise<void>;
  addMatch(input: NewMatchInput): Promise<void>;
  listTeams(): Promise<Team[]>;
  saveTournamentResult(tournamentId: string, result: Pick<TournamentResult, "championTeamId" | "candidates">): Promise<void>;
  listUsers(): Promise<AdminUser[]>;
  setUserRole(userId: string, role: "player" | "admin"): Promise<void>;
  resetPassword(userId: string, newPassword: string): Promise<void>;
  runSync(force?: { tournamentId: string }): Promise<SyncSummary>;
  searchLeagues(q: string): Promise<LeagueOption[]>;
}
