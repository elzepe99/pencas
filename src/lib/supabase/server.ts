import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabasePublicEnv, supabaseServiceKey } from "@/lib/env";

export function supabaseEnv() {
  const { url, anonKey } = supabasePublicEnv();
  if (!url || !anonKey) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY (o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY). En Vercel: Settings → Environment Variables, y después Redeploy.");
  }
  return { url, anon: anonKey };
}

/** Cliente con la sesión del usuario (cookies httpOnly). Respeta RLS. */
export async function createSupabaseServer() {
  // Primero las cookies: así la página es dinámica y, si faltan variables, el error sale al pedirla
  // y no en el build (un build fallido dejaría publicado el deploy anterior).
  const store = await cookies();
  const { url, anon } = supabaseEnv();
  return createServerClient(url, anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Llamado desde un Server Component: el proxy refresca la sesión.
        }
      },
    },
  });
}

/** Cliente con service role: salta RLS. Solo servidor (sync, admin de usuarios). */
export function createSupabaseAdmin() {
  const { url } = supabaseEnv();
  const key = supabaseServiceKey();
  if (!key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_SECRET_KEY)");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
