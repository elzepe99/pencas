import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { consumePendingInvite, ensureBootstrapAdmin } from "@/lib/auth";

// Vuelta de Google OAuth: intercambia el código por la sesión (cookie httpOnly).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (!code) return NextResponse.redirect(`${origin}/login?error=oauth`);
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(`${origin}/login?error=oauth`);
  await ensureBootstrapAdmin(data.user.id, data.user.email);
  const { data: profile } = await supabase.from("profiles").select("onboarded").eq("id", data.user.id).maybeSingle();
  if (!profile?.onboarded) return NextResponse.redirect(`${origin}/bienvenida`);
  const next = await consumePendingInvite();
  return NextResponse.redirect(`${origin}${next ?? "/"}`);
}
