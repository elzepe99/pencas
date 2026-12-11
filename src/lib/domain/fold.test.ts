import { describe, expect, it } from "vitest";
import { daysToFold } from "./fold";

// d = jugado, p = por jugar
const day = (s: string) => s.split("");
const done = (m: string) => m === "d";

describe("días jugados que se pliegan en fases largas", () => {
  it("pliega los jugados menos el último", () => {
    const days = [day("dddd"), day("dddd"), day("dddd"), day("pppp")];
    expect(daysToFold(days, done)).toBe(2); // quedan a la vista el 3.º día (jugado) y el 4.º
  });
  it("no pliega si son pocos (una fecha del Uruguayo)", () => {
    expect(daysToFold([day("dd"), day("ddd"), day("ppp")], done)).toBe(0);
  });
  it("no pliega una fase que ya se jugó entera", () => {
    expect(daysToFold([day("dddddddd"), day("dddddddd"), day("dddddddd")], done)).toBe(0);
  });
  it("frena en el primer día con algo pendiente", () => {
    const days = [day("dddddddd"), day("dddddddd"), day("dpdd"), day("pppp")];
    expect(daysToFold(days, done)).toBe(1);
  });
});
