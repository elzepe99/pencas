import { describe, expect, it } from "vitest";
import { isValidScore, outcomeOf, pointsFor, validateScoring } from "./scoring";
import { DEFAULT_SCORING } from "./types";

const s = (home: number, away: number) => ({ home, away });

describe("puntos de un pronóstico", () => {
  it("exacto da solo los puntos de exacto (no acumula)", () => {
    expect(outcomeOf(s(2, 1), s(2, 1))).toBe("exact");
    expect(pointsFor(s(2, 1), s(2, 1), DEFAULT_SCORING)).toBe(3);
  });
  it("ganador sin exacto", () => {
    expect(pointsFor(s(1, 0), s(3, 1), DEFAULT_SCORING)).toBe(1);
    expect(pointsFor(s(0, 2), s(1, 4), DEFAULT_SCORING)).toBe(1);
  });
  it("empate acertado sin exacto cuenta como ganador/empate", () => {
    expect(outcomeOf(s(1, 1), s(0, 0))).toBe("outcome");
    expect(pointsFor(s(1, 1), s(2, 2), DEFAULT_SCORING)).toBe(1);
  });
  it("errado da 0", () => {
    expect(pointsFor(s(1, 0), s(0, 1), DEFAULT_SCORING)).toBe(0);
    expect(pointsFor(s(1, 1), s(1, 0), DEFAULT_SCORING)).toBe(0);
  });
  it("sin pronóstico o sin resultado da 0", () => {
    expect(outcomeOf(null, s(1, 0))).toBeNull();
    expect(pointsFor(s(1, 0), null, DEFAULT_SCORING)).toBe(0);
  });
  it("usa la configuración del grupo", () => {
    const cfg = { exact: 5, outcome: 2, champion: 10, scorer: 5 };
    expect(pointsFor(s(2, 0), s(2, 0), cfg)).toBe(5);
    expect(pointsFor(s(2, 0), s(1, 0), cfg)).toBe(2);
  });
  it("valida goles y configuración", () => {
    expect(isValidScore(s(0, 0))).toBe(true);
    expect(isValidScore({ home: -1, away: 0 })).toBe(false);
    expect(isValidScore({ home: 1.5, away: 0 })).toBe(false);
    expect(validateScoring(DEFAULT_SCORING)).toBeNull();
    expect(validateScoring({ ...DEFAULT_SCORING, exact: 1, outcome: 2 })).not.toBeNull();
  });
});
