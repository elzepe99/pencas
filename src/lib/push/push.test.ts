import { describe, expect, it } from "vitest";
import { planNotifications, predKey, sentKey, type PlanInput, type PlanMatchInput } from "./plan";
import { runNotifications, type PushStore, type PushSubscriptionRecord, type SendResult } from "./runner";

const NOW = new Date("2027-04-10T20:00:00Z");
const at = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();

const match = (id: string, over: Partial<PlanMatchInput> = {}): PlanMatchInput => ({
  id, tournamentId: "lib", kickoffAt: at(30), status: "scheduled", home: null, away: null, resultAt: null, homeName: "Nacional", awayName: "Peñarol", ...over,
});

function input(over: Partial<PlanInput> = {}): PlanInput {
  return {
    now: NOW,
    matches: [],
    users: [{ id: "u1", notifyBeforeClose: true, notifyResults: true }],
    tournamentsByUser: new Map([["u1", new Set(["lib"])]]),
    predictions: new Map(),
    sent: new Set(),
    ...over,
  };
}

describe("aviso antes del cierre", () => {
  it("avisa los partidos sin pronóstico que arrancan en la próxima hora", () => {
    const msgs = planNotifications(input({ matches: [match("m1", { kickoffAt: at(45) }), match("m2", { kickoffAt: at(20) })] }));
    expect(msgs).toHaveLength(1);
    expect(msgs[0].payload.title).toBe("Te faltan 2 pronósticos");
    expect(msgs[0].payload.url).toBe("/partidos?t=lib");
    expect(msgs[0].marks.map((m) => m.matchId)).toEqual(["m2", "m1"]); // ordenados por kickoff
  });

  it("singular con un solo partido", () => {
    const [msg] = planNotifications(input({ matches: [match("m1")] }));
    expect(msg.payload.title).toBe("Te falta un pronóstico");
    expect(msg.payload.body).toContain("Nacional – Peñarol");
  });

  it("no avisa si ya pronosticó, si ya se avisó, si falta más de una hora o si ya empezó", () => {
    const msgs = planNotifications(input({
      matches: [match("pred"), match("sent"), match("lejos", { kickoffAt: at(61) }), match("empezo", { kickoffAt: at(-1) }), match("vivo", { status: "live" })],
      predictions: new Map([[predKey("u1", "pred"), { home: 1, away: 0 }]]),
      sent: new Set([sentKey("u1", "before_close", "sent")]),
    }));
    expect(msgs).toEqual([]);
  });

  it("no avisa cruces sin equipos definidos", () => {
    expect(planNotifications(input({ matches: [match("m1", { homeName: null })] }))).toEqual([]);
  });

  it("respeta la preferencia y solo avisa torneos donde está en un grupo", () => {
    const off = planNotifications(input({ matches: [match("m1")], users: [{ id: "u1", notifyBeforeClose: false, notifyResults: true }] }));
    expect(off).toEqual([]);
    const otro = planNotifications(input({ matches: [match("m1", { tournamentId: "sud" })] }));
    expect(otro).toEqual([]);
  });

  it("con partidos de varios torneos el link va al inicio", () => {
    const [msg] = planNotifications(input({
      matches: [match("m1"), match("m2", { tournamentId: "sud" })],
      tournamentsByUser: new Map([["u1", new Set(["lib", "sud"])]]),
    }));
    expect(msg.payload.url).toBe("/");
  });
});

describe("aviso de resultado", () => {
  const fin = (id: string, over: Partial<PlanMatchInput> = {}) => match(id, { status: "finished", kickoffAt: at(-120), home: 2, away: 1, resultAt: at(-5), ...over });

  it("dice si el pronóstico fue exacto, ganador o nada", () => {
    const msgs = planNotifications(input({
      matches: [fin("ex"), fin("gan"), fin("nada")],
      predictions: new Map([[predKey("u1", "ex"), { home: 2, away: 1 }], [predKey("u1", "gan"), { home: 1, away: 0 }], [predKey("u1", "nada"), { home: 0, away: 0 }]]),
    }));
    expect(msgs.map((m) => m.payload.body.split(":")[1].trim().split(" ")[0])).toEqual(["¡resultado", "acertaste", "esta"]);
    expect(msgs[0].payload.title).toBe("Final: Nacional 2–1 Peñarol");
    expect(msgs[0].payload.url).toBe("/partidos/ex");
  });

  it("avisa aunque no lo haya pronosticado", () => {
    const [msg] = planNotifications(input({ matches: [fin("m1")] }));
    expect(msg.payload.body).toMatch(/^No lo pronosticaste/);
  });

  it("no avisa resultados viejos ni ya avisados", () => {
    expect(planNotifications(input({ matches: [fin("cargado-hace-mucho", { resultAt: at(-6 * 60 - 1) }), fin("sin-dato", { resultAt: null }), fin("importado", { kickoffAt: at(-7 * 24 * 60 - 1) })] }))).toEqual([]);
    expect(planNotifications(input({ matches: [fin("m1")], sent: new Set([sentKey("u1", "result", "m1")]) }))).toEqual([]);
    expect(planNotifications(input({ matches: [fin("m1")], users: [{ id: "u1", notifyBeforeClose: true, notifyResults: false }] }))).toEqual([]);
  });

  it("avisa aunque el admin actualice al día siguiente", () => {
    expect(planNotifications(input({ matches: [fin("ayer", { kickoffAt: at(-26 * 60) })] }))).toHaveLength(1);
  });

  it("con muchos resultados juntos manda un solo resumen", () => {
    const msgs = planNotifications(input({
      matches: [fin("a"), fin("b"), fin("c"), fin("d")],
      predictions: new Map([[predKey("u1", "a"), { home: 2, away: 1 }], [predKey("u1", "b"), { home: 3, away: 0 }]]),
    }));
    expect(msgs).toHaveLength(1);
    expect(msgs[0].payload.title).toBe("Terminaron 4 partidos");
    expect(msgs[0].payload.body).toContain("1 exacto y 1 ganador");
    expect(msgs[0].marks).toHaveLength(4);
  });
});

describe("runNotifications", () => {
  function fakeStore(subs: PushSubscriptionRecord[]) {
    const marked: string[] = [];
    const removed: string[] = [];
    const store: PushStore = {
      async loadState() {
        const s = input({ matches: [match("m1")] });
        return { ...s, subscriptions: new Map([["u1", subs]]) };
      },
      async markSent(marks) { marked.push(...marks.map((m) => sentKey(m.userId, m.kind, m.matchId))); },
      async removeSubscription(endpoint) { removed.push(endpoint); },
    };
    return { store, marked, removed };
  }
  const sub = (e: string): PushSubscriptionRecord => ({ endpoint: e, p256dh: "k", auth: "a" });
  const sender = (r: Record<string, SendResult>) => async (s: PushSubscriptionRecord) => r[s.endpoint];

  it("manda a todos los dispositivos y marca como avisado", async () => {
    const { store, marked } = fakeStore([sub("a"), sub("b")]);
    const r = await runNotifications({ store, send: sender({ a: "ok", b: "ok" }), now: NOW });
    expect(r).toEqual({ messages: 1, delivered: 2, failed: 0, removed: 0 });
    expect(marked).toEqual([sentKey("u1", "before_close", "m1")]);
  });

  it("borra suscripciones vencidas", async () => {
    const { store, marked, removed } = fakeStore([sub("a"), sub("b")]);
    const r = await runNotifications({ store, send: sender({ a: "gone", b: "ok" }), now: NOW });
    expect(removed).toEqual(["a"]);
    expect(r.removed).toBe(1);
    expect(marked).toHaveLength(1);
  });

  it("si todo falla por un error transitorio, no marca (se reintenta)", async () => {
    const { store, marked } = fakeStore([sub("a")]);
    const r = await runNotifications({ store, send: async () => { throw new Error("timeout"); }, now: NOW });
    expect(r.failed).toBe(1);
    expect(marked).toEqual([]);
  });
});
