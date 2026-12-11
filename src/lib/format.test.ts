import { expect, it } from "vitest";
import { formatTime, formatWhen, toLocalInput } from "./format";

it("pasada la medianoche es 00:30, no 24:30", () => {
  expect(formatTime("2027-03-11T03:30:00Z")).toBe("00:30");
  expect(formatTime("2027-03-11T00:30:00Z")).toBe("21:30");
  expect(toLocalInput("2027-03-11T03:30:00Z")).toBe("2027-03-11T00:30");
});

it("sin horario lo dice una sola vez", () => {
  expect(formatWhen(null)).toBe("Horario a confirmar");
  expect(formatWhen("2027-03-11T03:30:00Z", new Date("2027-03-11T12:00:00Z"))).toBe("Hoy · 00:30");
  expect(formatWhen("2027-03-11T03:30:00Z", new Date(), false)).toBe("00:30");
});
