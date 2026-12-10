import { describe, expect, it } from "vitest";
import { areSpecialsOpen, arePredictionsPublic, isClosingSoon, isPredictionOpen, specialsCloseLabel, timeLeftLabel } from "./lock";

const base = { kickoffAt: "2027-03-10T22:00:00Z", status: "scheduled" as const, homeTeamId: "a", awayTeamId: "b" };

describe("cierre por kickoff", () => {
  it("abierto hasta un instante antes del kickoff", () => {
    expect(isPredictionOpen(base, new Date("2027-03-10T21:59:59Z"))).toBe(true);
  });
  it("cerrado exactamente en el kickoff y después", () => {
    expect(isPredictionOpen(base, new Date("2027-03-10T22:00:00Z"))).toBe(false);
    expect(isPredictionOpen(base, new Date("2027-03-10T23:00:00Z"))).toBe(false);
  });
  it("cerrado si ya está en vivo aunque el reloj diga que falta (kickoff adelantado)", () => {
    expect(isPredictionOpen({ ...base, status: "live" }, new Date("2027-03-10T21:00:00Z"))).toBe(false);
  });
  it("cruce sin definir no se puede pronosticar", () => {
    expect(isPredictionOpen({ ...base, awayTeamId: null }, new Date("2027-03-01T00:00:00Z"))).toBe(false);
  });
  it("postergado o cancelado no se pronostica", () => {
    expect(isPredictionOpen({ ...base, status: "postponed" }, new Date("2027-03-01T00:00:00Z"))).toBe(false);
  });
  it("el cierre de especiales no cuenta las fases previas", () => {
    expect(specialsCloseLabel([{ name: "Fase previa 1" }, { name: "Fase de grupos" }])).toBe("al empezar la fase de grupos");
    expect(specialsCloseLabel([{ name: "Apertura · Fecha 1" }])).toBe("con el primer partido");
  });
  it("especiales cierran con el primer partido del torneo", () => {
    expect(areSpecialsOpen("2027-02-07T19:00:00Z", new Date("2027-02-07T18:59:00Z"))).toBe(true);
    expect(areSpecialsOpen("2027-02-07T19:00:00Z", new Date("2027-02-07T19:00:00Z"))).toBe(false);
    expect(areSpecialsOpen(null, new Date())).toBe(true);
  });
  it("los pronósticos ajenos se ven recién al cerrar", () => {
    expect(arePredictionsPublic(base, new Date("2027-03-10T21:00:00Z"))).toBe(false);
    expect(arePredictionsPublic(base, new Date("2027-03-10T22:00:00Z"))).toBe(true);
  });
  it("etiquetas de tiempo restante", () => {
    const now = new Date("2027-03-10T19:45:00Z");
    expect(timeLeftLabel(base.kickoffAt, now)).toBe("2 h 15 min");
    expect(timeLeftLabel(base.kickoffAt, new Date("2027-03-10T21:30:00Z"))).toBe("30 min");
    expect(timeLeftLabel(base.kickoffAt, new Date("2027-03-08T21:00:00Z"))).toBe("2 días");
    expect(timeLeftLabel(base.kickoffAt, new Date("2027-03-11T00:00:00Z"))).toBe("Cerrado");
    expect(isClosingSoon(base.kickoffAt, now)).toBe(true);
  });
});
