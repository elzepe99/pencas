import { afterEach, describe, expect, it, vi } from "vitest";
import { siteUrl, vapidSubject } from "./env";

afterEach(() => vi.unstubAllEnvs());

function env(vars: Record<string, string | undefined>) {
  for (const k of ["NEXT_PUBLIC_SITE_URL", "VERCEL_PROJECT_PRODUCTION_URL", "NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL", "VAPID_SUBJECT"]) vi.stubEnv(k, vars[k] ?? "");
}

describe("dirección de la app (links de invitación)", () => {
  it("manda la configurada", () => {
    env({ NEXT_PUBLIC_SITE_URL: "https://penca.ejemplo.uy/", VERCEL_PROJECT_PRODUCTION_URL: "pencas.vercel.app" });
    expect(siteUrl()).toBe("https://penca.ejemplo.uy");
  });
  it("si falta, usa el dominio de producción de Vercel", () => {
    env({ VERCEL_PROJECT_PRODUCTION_URL: "pencas.vercel.app" });
    expect(siteUrl()).toBe("https://pencas.vercel.app");
  });
  it("en Vercel no deja un link a la compu", () => {
    env({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000", VERCEL_PROJECT_PRODUCTION_URL: "pencas.vercel.app" });
    expect(siteUrl()).toBe("https://pencas.vercel.app");
  });
  it("en la compu sigue siendo localhost", () => {
    env({});
    expect(siteUrl()).toBe("http://localhost:3000");
  });
});

describe("contacto de los avisos push", () => {
  it("cambia un contacto que Apple rechaza por la dirección de la app", () => {
    env({ VAPID_SUBJECT: "mailto:admin@penca.local", VERCEL_PROJECT_PRODUCTION_URL: "pencas.vercel.app" });
    expect(vapidSubject()).toBe("https://pencas.vercel.app");
  });
  it("sin contacto configurado usa la dirección de la app", () => {
    env({ NEXT_PUBLIC_SITE_URL: "https://penca.ejemplo.uy" });
    expect(vapidSubject()).toBe("https://penca.ejemplo.uy");
  });
  it("respeta un contacto real", () => {
    env({ VAPID_SUBJECT: "mailto:yo@example.com", VERCEL_PROJECT_PRODUCTION_URL: "pencas.vercel.app" });
    expect(vapidSubject()).toBe("mailto:yo@example.com");
  });
  it("en la compu deja el configurado", () => {
    env({ VAPID_SUBJECT: "mailto:admin@penca.local" });
    expect(vapidSubject()).toBe("mailto:admin@penca.local");
  });
});
