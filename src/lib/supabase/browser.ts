"use client";
import { createBrowserClient } from "@supabase/ssr";
import { supabasePublicEnv } from "@/lib/env";

export function createSupabaseBrowser() {
  const { url, anonKey } = supabasePublicEnv();
  return createBrowserClient(url!, anonKey!);
}
