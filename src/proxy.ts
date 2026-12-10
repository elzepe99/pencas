import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isDemoMode, supabasePublicEnv } from "@/lib/env";

// Refresca la sesión de Supabase en cada request (cookies httpOnly). En modo demo no hace nada.
export async function proxy(request: NextRequest) {
  const { url, anonKey: anon } = supabasePublicEnv();
  if (isDemoMode() || !url || !anon) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  // Verifica la firma acá mismo (sin ir a Supabase) y solo sale a la red si hay que renovar la sesión.
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|sw.js|offline.html|api/sync|.*\\.(?:svg|png|jpg|webp|woff2?)$).*)"],
};
