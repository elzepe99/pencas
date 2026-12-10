import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";

// Supabase simulado a nivel HTTP: se anotan las consultas que hace cada pantalla.
let calls: string[] = [];
const leo = { user_id: "u1", points: 10, rank: 2, prev_rank: 1 };
const ana = { user_id: "u2", points: 12, rank: 1, prev_rank: 2 };
const group = { id: "g1", tournament_id: "t1", name: "La familia", prize_description: null, invite_code: "ABC", pts_exact: 5, pts_outcome: 2, pts_champion: 10, pts_scorer: 5 };
const tables: Record<string, unknown> = {
  profiles: [{ id: "u1", name: "Leo", username: null, role: "player", auth_provider: "google", theme: "light", notify_before_close: true, notify_results: true, onboarded: true }],
  groups: [group],
  group_standings: [{ ...ana, exact_hits: 2, outcome_hits: 1 }, { ...leo, exact_hits: 1, outcome_hits: 2 }],
};
const fakeFetch: typeof fetch = async (input) => {
  const url = new URL(String(input));
  const table = url.pathname.split("/").pop()!;
  calls.push(table);
  let body = tables[table] ?? [];
  if (table === "memberships") {
    body = url.searchParams.has("group_id")
      ? [{ user_id: "u1", role: "admin", profile: { name: "Leo" } }, { user_id: "u2", role: "player", profile: { name: "Ana" } }]
      : [{ role: "admin", group: { ...group, members: [{ profile: { name: "Leo" }, standing: leo }, { profile: { name: "Ana" }, standing: ana }] } }];
  }
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
};

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdmin: () => { throw new Error("no se usa"); },
  createSupabaseServer: async () => {
    const db = createClient("http://penca.test", "anon", { global: { fetch: fakeFetch }, realtime: { transport: class {} as never }, auth: { persistSession: false, autoRefreshToken: false } });
    db.auth.getClaims = (async () => ({ data: { claims: { sub: "u1", email: "leo@example.com" } }, error: null })) as unknown as typeof db.auth.getClaims;
    return db;
  },
}));

const { createSupabaseRepo } = await import("./supabaseRepo");
beforeEach(() => { calls = []; });

describe("repo de Supabase", () => {
  it("pide el perfil una sola vez aunque lo pidan varios a la vez", async () => {
    const repo = await createSupabaseRepo();
    const [a, b] = await Promise.all([repo.getMe(), repo.getMe()]);
    expect(a).toEqual(b);
    expect(a?.email).toBe("leo@example.com");
    expect(calls).toEqual(["profiles"]);
  });

  it("lista mis grupos con una consulta, con puesto y líder", async () => {
    const repo = await createSupabaseRepo();
    const [g] = await repo.listMyGroups();
    expect(calls).toEqual(["profiles", "memberships"]);
    expect(g).toMatchObject({ members: 2, myRank: 2, prevRank: 1, myPoints: 10, leaderName: "Ana", role: "admin" });
  });

  it("arma la tabla del grupo pidiendo todo a la vez", async () => {
    const repo = await createSupabaseRepo();
    const g = await repo.getGroup("g1");
    expect([...calls].sort()).toEqual(["group_standings", "groups", "memberships", "profiles"]);
    expect(g?.standings.map((r) => [r.name, r.rank, r.isMe, r.role])).toEqual([["Ana", 1, false, "player"], ["Leo", 2, true, "admin"]]);
  });
});
