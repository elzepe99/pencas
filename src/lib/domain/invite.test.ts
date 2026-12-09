import { describe, expect, it } from "vitest";
import { generateInviteCode, parseInviteInput } from "./invite";

describe("códigos de invitación", () => {
  it("genera XXXX-NN sin caracteres ambiguos", () => {
    for (let i = 0; i < 50; i++) expect(generateInviteCode()).toMatch(/^[A-HJ-NP-Z]{4}-[2-9]{2}$/);
  });
  it("acepta código o link", () => {
    expect(parseInviteInput("amig-24")).toBe("AMIG-24");
    expect(parseInviteInput("AMIG24")).toBe("AMIG-24");
    expect(parseInviteInput("https://penca.app/i/amig-24")).toBe("AMIG-24");
    expect(parseInviteInput("http://localhost:3000/i/FAMI-08?x=1")).toBe("FAMI-08");
    expect(parseInviteInput("  ")).toBeNull();
    expect(parseInviteInput("ab")).toBeNull();
  });
});
