import { describe, expect, it } from "vitest";
import type { Team } from "./data/types";
import { isAwaitingResult } from "./domain/lock";
import { labelIn, updateNeeded } from "./tournaments";

const now = new Date("2027-03-10T22:00:00Z");
const at = (hours: number) => new Date(now.getTime() + hours * 3600_000).toISOString();

describe("partidos esperando resultado", () => {
  const w = (h: number, status: "scheduled" | "live" | "finished" | "postponed", hasResult = false) => isAwaitingResult({ kickoffAt: at(h), status, hasResult }, now);
  it("recién cuando ya debería haber terminado", () => {
    expect([w(1, "scheduled"), w(-1, "scheduled"), w(-3, "scheduled")]).toEqual([false, false, true]);
  });
  it("un 'en vivo' viejo también espera resultado, aunque tenga marcador parcial", () => {
    expect([w(-1, "live", true), w(-3, "live", true)]).toEqual([false, true]);
  });
  it("terminado solo si le falta el marcador; postergado nunca", () => {
    expect([w(-3, "finished", true), w(-3, "finished"), w(-3, "postponed")]).toEqual([false, true, false]);
  });
});

describe("aviso al admin para actualizar", () => {
  const t = (syncHours: number, autoSync = false) => ({ source: "api" as const, autoSync, lastFixtureSyncAt: at(syncHours) });
  const m = (h: number, status: "scheduled" | "finished" = "scheduled") => ({ kickoffAt: at(h) as string | null, status, result: status === "finished" ? { home: 1, away: 0 } : null, home: null, away: null });
  it("faltan resultados", () => {
    expect(updateNeeded(t(-1), [m(-3), m(-4), m(-30, "finished")], now)).toEqual({ reason: "results", count: 2 });
  });
  it("se juega pronto y los horarios tienen más de un día", () => {
    expect(updateNeeded(t(-25), [m(20)], now)).toEqual({ reason: "schedule" });
    expect(updateNeeded(t(-2), [m(20)], now)).toBeNull();
    expect(updateNeeded(t(-25), [m(72)], now)).toBeNull();
  });
  it("hay partidos sin hora confirmada hace días", () => {
    const team = { id: "x", name: "X", short: "X", logoUrl: null, c1: "", c2: "" } as unknown as Team;
    const noTime = { ...m(0), kickoffAt: null, home: team, away: team };
    expect(updateNeeded(t(-80), [noTime], now)).toEqual({ reason: "schedule" });
    expect(updateNeeded(t(-50), [noTime], now)).toBeNull();
    expect(updateNeeded(t(-80), [{ ...noTime, away: null }], now)).toBeNull();
  });
  it("nunca en torneos automáticos o manuales", () => {
    expect(updateNeeded(t(-25, true), [m(-3)], now)).toBeNull();
    expect(updateNeeded({ ...t(-25), source: "manual" }, [m(-3)], now)).toBeNull();
  });
});

it("suma la temporada solo si el nombre se repite", () => {
  const list = [{ name: "Campeonato Uruguayo", season: "2026" }, { name: "Campeonato Uruguayo", season: "2027" }, { name: "Copa Libertadores", season: "2027" }];
  expect(list.map((x) => labelIn(x, list))).toEqual(["Uruguayo 2026", "Uruguayo 2027", "Libertadores"]);
});
