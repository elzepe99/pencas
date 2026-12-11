import { describe, expect, it } from "vitest";
import { clearDrafts, loadDrafts, storeDraft } from "./drafts";

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k); },
    setItem: (k, v) => { m.set(k, String(v)); },
  };
}

const DAY = 24 * 60 * 60 * 1000;

describe("pronósticos sin guardar", () => {
  it("vuelven al volver a la pantalla", () => {
    const s = memoryStorage();
    storeDraft(s, "u1", "m1", { home: 2, away: 1 });
    storeDraft(s, "u1", "m2", { home: 0, away: null });
    expect(loadDrafts(s, "u1")).toEqual({ m1: { home: 2, away: 1 }, m2: { home: 0, away: null } });
  });
  it("son de cada usuario", () => {
    const s = memoryStorage();
    storeDraft(s, "mama", "m1", { home: 1, away: 1 });
    expect(loadDrafts(s, "papa")).toEqual({});
  });
  it("se borran al guardarlos", () => {
    const s = memoryStorage();
    storeDraft(s, "u1", "m1", { home: 2, away: 1 });
    storeDraft(s, "u1", "m2", { home: 3, away: 0 });
    clearDrafts(s, "u1", ["m1"]);
    expect(loadDrafts(s, "u1")).toEqual({ m2: { home: 3, away: 0 } });
    clearDrafts(s, "u1", ["m2"]);
    expect(s.length).toBe(0);
  });
  it("vencen a la semana", () => {
    const s = memoryStorage();
    const t0 = Date.parse("2027-04-01T12:00:00Z");
    storeDraft(s, "u1", "viejo", { home: 1, away: 0 }, t0);
    storeDraft(s, "u1", "nuevo", { home: 2, away: 2 }, t0 + 6 * DAY);
    expect(loadDrafts(s, "u1", t0 + 7 * DAY + 1)).toEqual({ nuevo: { home: 2, away: 2 } });
  });
  it("ignora datos rotos", () => {
    const s = memoryStorage();
    s.setItem("penca:borradores:u1", "{no es json");
    expect(loadDrafts(s, "u1")).toEqual({});
    s.setItem("penca:borradores:u1", JSON.stringify({ m1: { home: -1, away: 2, at: Date.now() }, m2: { home: 99, away: 0, at: Date.now() } }));
    expect(loadDrafts(s, "u1")).toEqual({});
  });
});
