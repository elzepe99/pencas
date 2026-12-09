import { describe, expect, it } from "vitest";
import { can, canChangeRole } from "./permissions";

const player = { id: "p", role: "player" as const };
const admin = { id: "a", role: "admin" as const };

describe("permisos por rol", () => {
  it("todos pronostican, crean grupos y se unen", () => {
    for (const a of ["predict", "group.create", "group.join"] as const) {
      expect(can(player, a)).toBe(true);
      expect(can(admin, a)).toBe(true);
    }
  });
  it("sin sesión no puede nada", () => {
    expect(can(null, "predict")).toBe(false);
  });
  it("jugador no edita grupos ajenos; admin de grupo sí el suyo", () => {
    expect(can(player, "group.edit", { membershipRole: "player" })).toBe(false);
    expect(can(player, "group.edit", { membershipRole: null })).toBe(false);
    expect(can(player, "group.removeMember", { membershipRole: "admin" })).toBe(true);
    expect(can(player, "group.delete", { membershipRole: "admin" })).toBe(true);
  });
  it("admin global edita cualquier grupo", () => {
    expect(can(admin, "group.regenerateCode", { membershipRole: null })).toBe(true);
  });
  it("solo admin global maneja torneos, resultados y roles", () => {
    expect(can(player, "tournament.manage", { membershipRole: "admin" })).toBe(false);
    expect(can(player, "match.editResult")).toBe(false);
    expect(can(admin, "match.editResult")).toBe(true);
    expect(can(admin, "user.setGlobalRole")).toBe(true);
  });
  it("un admin no se saca el rol a sí mismo", () => {
    expect(canChangeRole(admin, "a")).toBe(false);
    expect(canChangeRole(admin, "p")).toBe(true);
    expect(canChangeRole(player, "a")).toBe(false);
  });
});
