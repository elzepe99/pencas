import "server-only";
import { cache } from "react";
import { isDemoMode } from "@/lib/env";
import type { Repo } from "./repo";

/** Repo por request (cacheado dentro del mismo render). */
export const getRepo = cache(async (): Promise<Repo> => {
  if (isDemoMode()) {
    const { createDemoRepo } = await import("./demoRepo");
    return createDemoRepo();
  }
  const { createSupabaseRepo } = await import("./supabaseRepo");
  return createSupabaseRepo();
});

export { RepoError } from "./repo";
export type * from "./types";
