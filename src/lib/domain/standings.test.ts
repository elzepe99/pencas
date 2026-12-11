import { describe, expect, it } from "vitest";
import { computeStandings, rankDelta } from "./standings";
import { DEFAULT_SCORING } from "./types";

const members = [
  { userId: "u1", name: "Sofía" },
  { userId: "u2", name: "Carlos" },
  { userId: "u3", name: "Ana" },
];
const matches = [
  { id: "m1", status: "finished" as const, result: { home: 2, away: 1 } },
  { id: "m2", status: "finished" as const, result: { home: 0, away: 0 } },
  { id: "m3", status: "scheduled" as const, result: null },
];

describe("tabla del grupo", () => {
  it("suma puntos y ordena por puntos", () => {
    const rows = computeStandings({
      members, matches, scoring: DEFAULT_SCORING,
      predictions: [
        { userId: "u1", matchId: "m1", home: 2, away: 1 }, // 3
        { userId: "u1", matchId: "m2", home: 1, away: 1 }, // 1
        { userId: "u2", matchId: "m1", home: 1, away: 0 }, // 1
        { userId: "u2", matchId: "m3", home: 5, away: 0 }, // no terminado
      ],
    });
    expect(rows.map((r) => [r.name, r.points, r.rank])).toEqual([["Sofía", 4, 1], ["Carlos", 1, 2], ["Ana", 0, 3]]);
    expect(rows[0].exactHits).toBe(1);
    expect(rows[0].outcomeHits).toBe(1);
  });

  it("desempata por exactos, después aciertos, después alfabético", () => {
    const rows = computeStandings({
      members, matches, scoring: { exact: 2, outcome: 1, champion: 0, scorer: 0 },
      predictions: [
        { userId: "u1", matchId: "m1", home: 1, away: 0 }, // 1 outcome
        { userId: "u1", matchId: "m2", home: 2, away: 2 }, // 1 outcome → 2 pts, 0 exactos
        { userId: "u2", matchId: "m1", home: 2, away: 1 }, // 2 pts, 1 exacto
        { userId: "u3", matchId: "m2", home: 0, away: 0 }, // 2 pts, 1 exacto
      ],
    });
    // Carlos y Ana: 2 pts y 1 exacto → comparten el 1.º (en la lista, por nombre). Sofía: 2 pts, 0 exactos.
    expect(rows.map((r) => [r.name, r.rank])).toEqual([["Ana", 1], ["Carlos", 1], ["Sofía", 3]]);
  });

  it("los empatados en todo comparten el puesto", () => {
    const rows = computeStandings({ members, matches, scoring: DEFAULT_SCORING, predictions: [] });
    expect(rows.map((r) => r.rank)).toEqual([1, 1, 1]);
  });

  it("suma campeón y goleador al final del torneo", () => {
    const rows = computeStandings({
      members, matches, scoring: DEFAULT_SCORING, predictions: [],
      specials: [
        { userId: "u1", championTeamId: "pen", scorerName: "maxi silvera" },
        { userId: "u2", championTeamId: "nac", scorerName: "Edinson Cavani" },
      ],
      tournamentResult: { championTeamId: "pen", topScorers: ["Maxi Silvera", "Edinson Cavani"] },
    });
    const by = Object.fromEntries(rows.map((r) => [r.userId, r]));
    expect(by.u1.points).toBe(15);
    expect(by.u1.championHit && by.u1.scorerHit).toBe(true);
    expect(by.u2.points).toBe(5);
  });

  it("ignora pronósticos de quien no es miembro", () => {
    const rows = computeStandings({
      members, matches, scoring: DEFAULT_SCORING,
      predictions: [{ userId: "intruso", matchId: "m1", home: 2, away: 1 }, { userId: "u3", matchId: "m1", home: 2, away: 1 }],
    });
    expect(rows).toHaveLength(3);
    expect(rows[0].userId).toBe("u3");
  });

  describe("flechas: comparan con la tabla antes del último día con partidos", () => {
    // Sábado y domingo en Uruguay (UTC-3)
    const sat = "2027-04-10T20:00:00Z";
    const sun = "2027-04-11T20:00:00Z";
    const two = [
      { id: "s1", status: "finished" as const, result: { home: 1, away: 0 }, kickoffAt: sat },
      { id: "d1", status: "finished" as const, result: { home: 0, away: 2 }, kickoffAt: sun },
      { id: "d2", status: "finished" as const, result: { home: 1, away: 1 }, kickoffAt: sun },
    ];
    const preds = [
      { userId: "u1", matchId: "s1", home: 1, away: 0 }, // Sofía: 3 el sábado
      { userId: "u3", matchId: "d1", home: 0, away: 2 }, // Ana: 3 + 3 el domingo
      { userId: "u3", matchId: "d2", home: 1, away: 1 },
    ];
    it("muestran lo que cambió con los partidos del último día", () => {
      const rows = computeStandings({ members, matches: two, predictions: preds, scoring: DEFAULT_SCORING });
      const by = Object.fromEntries(rows.map((r) => [r.name, r]));
      expect([by.Ana.rank, by.Ana.prevRank, rankDelta(by.Ana)]).toEqual([1, 2, 1]);
      expect([by.Sofía.rank, by.Sofía.prevRank, rankDelta(by.Sofía)]).toEqual([2, 1, -1]);
      expect([by.Carlos.rank, by.Carlos.prevRank]).toEqual([3, 2]); // estaba empatado 2.º y Ana lo pasó
    });
    it("no inventan movimiento si nadie cambió de puesto, aunque se carguen varios resultados juntos", () => {
      const rows = computeStandings({ members, matches: two, scoring: DEFAULT_SCORING, predictions: [
        { userId: "u1", matchId: "s1", home: 1, away: 0 }, { userId: "u1", matchId: "d1", home: 0, away: 2 },
        { userId: "u2", matchId: "s1", home: 2, away: 0 }, { userId: "u2", matchId: "d2", home: 0, away: 0 },
      ] });
      expect(rows.map((r) => rankDelta(r))).toEqual([0, 0, 0]);
    });
    it("sumar a alguien al grupo no mueve las flechas de los demás", () => {
      const before = computeStandings({ members, matches: two, predictions: preds, scoring: DEFAULT_SCORING });
      const after = computeStandings({ members: [...members, { userId: "u4", name: "Beto" }], matches: two, predictions: preds, scoring: DEFAULT_SCORING });
      const delta = (rows: typeof before, id: string) => rankDelta(rows.find((r) => r.userId === id)!);
      for (const id of ["u1", "u2", "u3"]) expect(delta(after, id)).toBe(delta(before, id));
      expect(delta(after, "u4")).toBe(delta(after, "u2")); // el nuevo, igual que alguien con su mismo puntaje
    });
    it("sin un día anterior no hay flechas", () => {
      const rows = computeStandings({ members, matches: [two[0]], predictions: preds, scoring: DEFAULT_SCORING });
      expect(rows.every((r) => r.prevRank === null)).toBe(true);
    });
  });

  it("recalcula con otro puntaje de grupo", () => {
    const preds = [{ userId: "u1", matchId: "m1", home: 2, away: 1 }];
    const a = computeStandings({ members, matches, predictions: preds, scoring: DEFAULT_SCORING });
    const b = computeStandings({ members, matches, predictions: preds, scoring: { ...DEFAULT_SCORING, exact: 5 } });
    expect(a[0].points).toBe(3);
    expect(b[0].points).toBe(5);
  });
});
