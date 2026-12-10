import type { SupabaseClient } from "@supabase/supabase-js";
import type { Score } from "@/lib/domain/types";
import { predKey, sentKey, type PlanMatchInput } from "./plan";
import type { PushStore, PushSubscriptionRecord } from "./runner";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** PushStore sobre Supabase con la service role key (salta RLS; solo servidor). */
export function createSupabasePushStore(db: SupabaseClient): PushStore {
  const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
    if (r.error) throw new Error(r.error.message);
    return r.data as T;
  };
  return {
    async loadState({ from, to, resultSince }) {
      const subsRows = must(await db.from("push_subscriptions").select("user_id, endpoint, p256dh, auth")) as { user_id: string; endpoint: string; p256dh: string; auth: string }[];
      const subscriptions = new Map<string, PushSubscriptionRecord[]>();
      for (const s of subsRows) {
        const list = subscriptions.get(s.user_id) ?? [];
        list.push({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth });
        subscriptions.set(s.user_id, list);
      }
      const userIds = [...subscriptions.keys()];
      const empty = { matches: [], users: [], tournamentsByUser: new Map(), predictions: new Map(), sent: new Set<string>(), subscriptions };
      if (!userIds.length) return empty;

      const [profiles, mems, matchRows] = await Promise.all([
        db.from("profiles").select("id, notify_before_close, notify_results").in("id", userIds),
        db.from("memberships").select("user_id, group:groups(tournament_id)").in("user_id", userIds),
        db.from("matches")
          .select("id, tournament_id, kickoff_at, status, home_goals_90, away_goals_90, result_at, home:teams!matches_home_team_id_fkey(name), away:teams!matches_away_team_id_fkey(name)")
          .or(`status.eq.scheduled,and(status.eq.finished,result_at.gte."${resultSince.toISOString()}")`).gte("kickoff_at", from.toISOString()).lte("kickoff_at", to.toISOString()),
      ]);
      const matches: PlanMatchInput[] = (must(matchRows) as any[]).map((m) => ({
        id: m.id, tournamentId: m.tournament_id, kickoffAt: m.kickoff_at, status: m.status, home: m.home_goals_90, away: m.away_goals_90, resultAt: m.result_at,
        homeName: m.home?.name ?? null, awayName: m.away?.name ?? null,
      }));
      if (!matches.length) return { ...empty, users: [] };

      const tournamentsByUser = new Map<string, Set<string>>();
      for (const m of must(mems) as any[]) {
        const tid = m.group?.tournament_id;
        if (!tid) continue;
        const set = tournamentsByUser.get(m.user_id) ?? new Set<string>();
        set.add(tid);
        tournamentsByUser.set(m.user_id, set);
      }

      const matchIds = matches.map((m) => m.id);
      const [preds, log] = await Promise.all([
        db.from("predictions").select("user_id, match_id, home_goals, away_goals").in("user_id", userIds).in("match_id", matchIds),
        db.from("notification_log").select("user_id, kind, match_id").in("user_id", userIds).in("match_id", matchIds),
      ]);
      const predictions = new Map<string, Score>((must(preds) as any[]).map((p) => [predKey(p.user_id, p.match_id), { home: p.home_goals, away: p.away_goals }]));
      const sent = new Set<string>((must(log) as any[]).map((l) => sentKey(l.user_id, l.kind, l.match_id)));

      return {
        matches,
        users: (must(profiles) as any[]).map((p) => ({ id: p.id, notifyBeforeClose: p.notify_before_close, notifyResults: p.notify_results })),
        tournamentsByUser, predictions, sent, subscriptions,
      };
    },
    async markSent(marks) {
      const rows = marks.map((m) => ({ user_id: m.userId, kind: m.kind, match_id: m.matchId }));
      must(await db.from("notification_log").upsert(rows, { onConflict: "user_id,kind,match_id", ignoreDuplicates: true }));
    },
    async removeSubscription(endpoint) {
      must(await db.from("push_subscriptions").delete().eq("endpoint", endpoint));
    },
  };
}
