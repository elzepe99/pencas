import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createUsernameAccount, MAX_SIGNUPS_PER_HOUR } from "./signup";

function fake(count: number | null, code?: string) {
  const createUser = vi.fn(async () => ({ data: {}, error: code ? { code, status: 422 } : null }));
  const q = { select: () => q, not: () => q, gte: async () => ({ count, error: count == null ? { message: "x" } : null }) };
  return { client: { from: () => q, auth: { admin: { createUser } } } as unknown as SupabaseClient, createUser };
}
const input = { username: "leo_10", password: "una-clave-larga", name: "Leo" };

describe("crear cuenta con usuario y contraseña", () => {
  it("queda confirmada, sin depender de un mail", async () => {
    const f = fake(0);
    expect(await createUsernameAccount(f.client, input)).toEqual({ error: null });
    expect(f.createUser).toHaveBeenCalledWith({ email: "leo_10@usuarios.penca.local", password: input.password, email_confirm: true, user_metadata: { name: "Leo", username: "leo_10" } });
  });
  it("avisa si el usuario ya existe", async () => {
    expect((await createUsernameAccount(fake(0, "email_exists").client, input)).error).toContain("ya existe");
  });
  it("frena si hubo demasiados registros o no se puede saber", async () => {
    for (const n of [MAX_SIGNUPS_PER_HOUR, null]) {
      const f = fake(n);
      expect((await createUsernameAccount(f.client, input)).error).toBeTruthy();
      expect(f.createUser).not.toHaveBeenCalled();
    }
  });
});
