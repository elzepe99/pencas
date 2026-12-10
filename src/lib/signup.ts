import type { SupabaseClient } from "@supabase/supabase-js";
import { usernameToEmail } from "@/lib/env";

/** Cuentas con usuario y contraseña que se pueden crear por hora, entre todos. */
export const MAX_SIGNUPS_PER_HOUR = 30;

/**
 * Crea una cuenta con usuario y contraseña, ya confirmada. `admin` es el cliente con service role (solo servidor).
 * No sirve el signUp común: Supabase mandaría un mail de confirmación y estas cuentas usan un email interno que no existe.
 * Como así se saltea el límite de registros de Supabase, el tope se controla acá contra la base.
 */
export async function createUsernameAccount(admin: SupabaseClient, input: { username: string; password: string; name: string }): Promise<{ error: string | null }> {
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count, error: countError } = await admin.from("profiles").select("id", { count: "exact", head: true }).not("username", "is", null).gte("created_at", since);
  if (countError || count == null) return { error: "No pudimos crear la cuenta. Probá de nuevo en un rato." };
  if (count >= MAX_SIGNUPS_PER_HOUR) return { error: "Se crearon muchas cuentas en la última hora. Probá más tarde o entrá con Google." };

  const { error } = await admin.auth.admin.createUser({
    email: usernameToEmail(input.username), password: input.password, email_confirm: true,
    user_metadata: { name: input.name, username: input.username },
  });
  if (!error) return { error: null };
  if (error.code === "email_exists" || error.code === "user_already_exists") return { error: "Ese usuario ya existe. Elegí otro o entrá con tu contraseña." };
  if (error.code === "weak_password") return { error: "Esa contraseña es muy fácil de adivinar. Elegí otra." };
  console.error("[registro]", error.code, error.status);
  return { error: "No pudimos crear la cuenta. Probá de nuevo en un rato." };
}
