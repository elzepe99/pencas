import { describe, expect, it } from "vitest";
import { isScorerHit, normalizeName, resolveTopScorers } from "./scorers";

describe("desempate del goleador", () => {
  it("gana el de más goles", () => {
    expect(resolveTopScorers([
      { name: "A", goals: 7, assists: 0, minutes: 900 },
      { name: "B", goals: 6, assists: 5, minutes: 400 },
    ])).toEqual(["A"]);
  });
  it("con goles iguales, más asistencias", () => {
    expect(resolveTopScorers([
      { name: "A", goals: 7, assists: 1, minutes: 900 },
      { name: "B", goals: 7, assists: 3, minutes: 990 },
    ])).toEqual(["B"]);
  });
  it("con goles y asistencias iguales, menos minutos por gol", () => {
    expect(resolveTopScorers([
      { name: "A", goals: 6, assists: 2, minutes: 600 },
      { name: "B", goals: 6, assists: 2, minutes: 540 },
    ])).toEqual(["B"]);
  });
  it("si sigue el empate, valen todos", () => {
    expect(resolveTopScorers([
      { name: "A", goals: 6, assists: 2, minutes: 540 },
      { name: "B", goals: 6, assists: 2, minutes: 540 },
      { name: "C", goals: 5, assists: 9, minutes: 100 },
    ])).toEqual(["A", "B"]);
  });
  it("sin goles no hay goleador", () => {
    expect(resolveTopScorers([{ name: "A", goals: 0, assists: 0, minutes: 0 }])).toEqual([]);
  });
  it("compara nombres sin tildes ni mayúsculas", () => {
    expect(normalizeName("  Facundo   Tórres ")).toBe("facundo torres");
    expect(isScorerHit("facundo torres", ["Facundo Tórres"])).toBe(true);
    expect(isScorerHit("Cavani", ["Edinson Cavani"])).toBe(false);
    expect(isScorerHit("", ["X"])).toBe(false);
  });
});
