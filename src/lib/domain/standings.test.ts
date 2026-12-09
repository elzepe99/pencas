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
    // Carlos y Ana: 2 pts y 1 exacto → alfabético. Sofía: 2 pts, 0 exactos.
    expect(rows.map((r) => r.name)).toEqual(["Ana", "Carlos", "Sofía"]);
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

  it("ignora pronósticos de quien no es miembro y calcula movimiento", () => {
    const rows = computeStandings({
      members, matches, scoring: DEFAULT_SCORING,
      predictions: [{ userId: "intruso", matchId: "m1", home: 2, away: 1 }, { userId: "u3", matchId: "m1", home: 2, away: 1 }],
      previousRanks: { u3: 3, u1: 1 },
    });
    expect(rows).toHaveLength(3);
    expect(rows[0].userId).toBe("u3");
    expect(rankDelta(rows[0])).toBe(2);
    expect(rankDelta(rows.find((r) => r.userId === "u2")!)).toBe(0);
  });

  it("recalcula con otro puntaje de grupo", () => {
    const preds = [{ userId: "u1", matchId: "m1", home: 2, away: 1 }];
    const a = computeStandings({ members, matches, predictions: preds, scoring: DEFAULT_SCORING });
    const b = computeStandings({ members, matches, predictions: preds, scoring: { ...DEFAULT_SCORING, exact: 5 } });
    expect(a[0].points).toBe(3);
    expect(b[0].points).toBe(5);
  });
});
