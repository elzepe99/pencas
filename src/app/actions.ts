"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getRepo, RepoError } from "@/lib/data";
import { DEMO_USER_COOKIE } from "@/lib/data/demoRepo";
import { consumePendingInvite, ensureBootstrapAdmin, loginRateLimited } from "@/lib/auth";
import { parseInviteInput } from "@/lib/domain/invite";
import { isDemoMode, usernameToEmail } from "@/lib/env";
import { fromLocalInput, plural } from "@/lib/format";
import { createUsernameAccount } from "@/lib/signup";

export type FormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; message?: string } | null;

const GENERIC = "No pudimos guardar. Revisá tu conexión y probá de nuevo.";
const errMsg = (e: unknown) => {
  if (!(e instanceof RepoError)) return GENERIC;
  if (e.code === "forbidden") return /^[A-ZÁÉÍÓÚ¿]/.test(e.message) && /[áéíóúñ]|No |Solo /.test(e.message) ? e.message : "No tenés permiso para hacer esto.";
  if (e.code === "invalid" || e.code === "closed" || e.code === "not_found") return e.message;
  return GENERIC;
};
const int = (v: FormDataEntryValue | null, def = 0) => { const n = Number(v); return Number.isInteger(n) ? n : def; };

// ─── Pronósticos ───
export async function savePredictionsAction(items: { matchId: string; home: number; away: number }[]) {
  const parsed = z.array(z.object({ matchId: z.string().regex(/^[0-9a-f-]{36}$/i), home: z.number().int().min(0).max(30), away: z.number().int().min(0).max(30) })).max(200).safeParse(items);
  if (!parsed.success) return { saved: [], closed: [], invalid: items.map((i) => i.matchId), error: "Hay goles fuera de rango (0 a 30)." };
  try {
    const r = await (await getRepo()).savePredictions(parsed.data);
    revalidatePath("/", "layout");
    return { ...r, error: null as string | null };
  } catch (e) {
    return { saved: [], closed: [], invalid: [], error: errMsg(e) };
  }
}

export async function saveSpecialAction(_: FormState, fd: FormData): Promise<FormState> {
  const tid = String(fd.get("tournamentId"));
  const champion = String(fd.get("champion") || "") || null;
  const picked = String(fd.get("scorer") || "");
  const other = String(fd.get("scorerOther") || "").trim();
  const scorer = picked === "__otro" ? other : picked;
  if (picked === "__otro" && !other) return { fieldErrors: { scorerOther: "Escribí el nombre del jugador." } };
  try {
    await (await getRepo()).saveSpecial(tid, champion, scorer || null);
    revalidatePath("/", "layout");
    return { ok: true, message: "Campeón y goleador guardados" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

// ─── Grupos ───
const groupSchema = z.object({
  name: z.string().trim().min(1, "Poné un nombre para el grupo.").max(60, "Usá hasta 60 caracteres."),
  prize: z.string().trim().max(280, "Usá hasta 280 caracteres.").optional(),
  exact: z.number().int().min(0).max(100), outcome: z.number().int().min(0).max(100),
  champion: z.number().int().min(0).max(100), scorer: z.number().int().min(0).max(100),
});
function readGroup(fd: FormData) {
  return groupSchema.safeParse({
    name: fd.get("name") ?? "", prize: String(fd.get("prize") ?? ""),
    exact: int(fd.get("exact"), 3), outcome: int(fd.get("outcome"), 1), champion: int(fd.get("champion"), 10), scorer: int(fd.get("scorer"), 5),
  });
}
const fieldErrors = (e: z.ZodError) => Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message]));

export async function createGroupAction(_: FormState, fd: FormData): Promise<FormState> {
  const p = readGroup(fd);
  const tournamentId = String(fd.get("tournamentId") || "");
  if (!p.success) return { fieldErrors: fieldErrors(p.error) };
  if (!tournamentId) return { fieldErrors: { tournamentId: "Elegí el torneo." } };
  let id: string;
  try {
    id = await (await getRepo()).createGroup({ tournamentId, name: p.data.name, prize: p.data.prize || null, scoring: { exact: p.data.exact, outcome: p.data.outcome, champion: p.data.champion, scorer: p.data.scorer } });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  redirect(`/grupos/${id}?nuevo=1`);
}

export async function updateGroupAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("groupId"));
  const p = readGroup(fd);
  if (!p.success) return { fieldErrors: fieldErrors(p.error) };
  try {
    await (await getRepo()).updateGroup(id, { name: p.data.name, prize: p.data.prize || null, scoring: { exact: p.data.exact, outcome: p.data.outcome, champion: p.data.champion, scorer: p.data.scorer } });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Cambios guardados. La tabla se recalculó." };
}

export async function deleteGroupAction(fd: FormData) {
  await (await getRepo()).deleteGroup(String(fd.get("groupId")));
  revalidatePath("/", "layout");
  redirect("/grupos?borrado=1");
}

export async function removeMemberAction(fd: FormData) {
  const gid = String(fd.get("groupId"));
  await (await getRepo()).removeMember(gid, String(fd.get("userId")));
  revalidatePath(`/grupos/${gid}`, "layout");
}

export async function leaveGroupAction(fd: FormData) {
  const repo = await getRepo();
  const me = await repo.getMe();
  if (!me) redirect("/login");
  await repo.removeMember(String(fd.get("groupId")), me.id);
  revalidatePath("/", "layout");
  redirect("/grupos");
}

export async function regenerateCodeAction(fd: FormData) {
  const gid = String(fd.get("groupId"));
  await (await getRepo()).regenerateCode(gid);
  revalidatePath(`/grupos/${gid}`, "layout");
}

export async function joinGroupAction(_: FormState, fd: FormData): Promise<FormState> {
  const code = parseInviteInput(String(fd.get("code") ?? ""));
  if (!code) return { fieldErrors: { code: "Pegá el código (por ejemplo AMIG-24) o el link que te pasaron." } };
  let id: string;
  try {
    id = await (await getRepo()).joinGroup(code);
  } catch (e) {
    return { fieldErrors: { code: e instanceof RepoError && e.code === "not_found" ? "No hay ningún grupo con ese código. Revisalo o pedile uno nuevo al admin." : errMsg(e) } };
  }
  revalidatePath("/", "layout");
  redirect(`/grupos/${id}?bienvenida=1`);
}

export async function acceptInviteAction(fd: FormData) {
  const id = await (await getRepo()).joinGroup(String(fd.get("code")));
  revalidatePath("/", "layout");
  redirect(`/grupos/${id}?bienvenida=1`);
}

// ─── Perfil ───
export async function setThemeAction(theme: "light" | "dark") {
  try { await (await getRepo()).updateProfile({ theme }); revalidatePath("/perfil"); } catch { /* sin sesión: queda en localStorage */ }
}

export async function setNotifyAction(key: "notifyBeforeClose" | "notifyResults", value: boolean) {
  await (await getRepo()).updateProfile({ [key]: value });
  revalidatePath("/perfil");
}

// ─── Notificaciones push ───
const pushSubSchema = z.object({
  endpoint: z.string().max(1000).regex(/^https:\/\//),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

export async function savePushSubscriptionAction(sub: unknown, userAgent: string | null): Promise<{ ok: boolean; error?: string }> {
  const parsed = pushSubSchema.safeParse(sub);
  if (!parsed.success) return { ok: false, error: "El navegador devolvió una suscripción inválida. Probá de nuevo." };
  try {
    await (await getRepo()).savePushSubscription({ endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth, userAgent: userAgent?.slice(0, 300) ?? null });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function deletePushSubscriptionAction(endpoint: string) {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return;
  await (await getRepo()).deletePushSubscription(endpoint);
}

export async function sendTestPushAction(): Promise<{ ok: boolean; message: string }> {
  const { createWebPushSender } = await import("@/lib/push/webpush");
  const send = createWebPushSender();
  if (!send) return { ok: false, message: "Las notificaciones no están configuradas en este servidor (faltan las claves VAPID)." };
  const repo = await getRepo();
  const subs = await repo.myPushSubscriptions();
  if (!subs.length) return { ok: false, message: "No tenés notificaciones activadas en ningún dispositivo." };
  let ok = 0;
  for (const sub of subs) {
    const r = await send(sub, { title: "Notificaciones activadas", body: "Así te vamos a avisar antes del cierre y cuando termine un partido.", url: "/perfil", tag: "test" });
    if (r === "ok") ok++;
    else if (r === "gone") await repo.deletePushSubscription(sub.endpoint);
  }
  if (!ok) return { ok: false, message: "No pudimos mandar la prueba. Desactivá y volvé a activar las notificaciones." };
  return { ok: true, message: ok === 1 ? "Prueba enviada" : `Prueba enviada a ${ok} dispositivos` };
}

export async function onboardingAction(_: FormState, fd: FormData): Promise<FormState> {
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 40) return { fieldErrors: { name: "Usá entre 2 y 40 caracteres." } };
  await (await getRepo()).updateProfile({ name, onboarded: true });
  revalidatePath("/", "layout");
  const next = await consumePendingInvite();
  redirect(next ?? "/");
}

export async function updateNameAction(_: FormState, fd: FormData): Promise<FormState> {
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 40) return { fieldErrors: { name: "Usá entre 2 y 40 caracteres." } };
  await (await getRepo()).updateProfile({ name });
  revalidatePath("/", "layout");
  return { ok: true, message: "Nombre actualizado" };
}

// ─── Auth ───
const userRe = /^[a-z0-9_.]{3,24}$/;
export async function passwordLoginAction(_: FormState, fd: FormData): Promise<FormState> {
  const username = String(fd.get("username") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const mode = String(fd.get("mode") ?? "login");
  const errs: Record<string, string> = {};
  if (!userRe.test(username)) errs.username = "Usá de 3 a 24 letras minúsculas, números, punto o guion bajo.";
  if (password.length < 8) errs.password = "La contraseña tiene al menos 8 caracteres.";
  const name = String(fd.get("name") ?? "").trim();
  if (mode === "signup" && (name.length < 2 || name.length > 40)) errs.name = "Usá entre 2 y 40 caracteres.";
  if (Object.keys(errs).length) return { fieldErrors: errs };
  if (isDemoMode()) return { error: "En el modo demo entrás directo como Leo: usá «Entrar al demo»." };
  if (loginRateLimited(username)) return { error: "Demasiados intentos. Esperá 10 minutos y probá de nuevo." };

  const { createSupabaseServer, createSupabaseAdmin } = await import("@/lib/supabase/server");
  const sb = await createSupabaseServer();
  const email = usernameToEmail(username);
  if (mode === "signup") {
    const created = await createUsernameAccount(createSupabaseAdmin(), { username, password, name });
    if (created.error) return { error: created.error };
  }
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return { error: mode === "signup" ? "Tu cuenta quedó creada, pero no pudimos entrar. Tocá «Ya tengo cuenta: entrar»." : "Usuario o contraseña incorrectos." };
  await ensureBootstrapAdmin(data.user.id, data.user.email);
  const next = await consumePendingInvite();
  redirect(next ?? "/");
}

export async function logoutAction() {
  if (isDemoMode()) {
    (await cookies()).delete(DEMO_USER_COOKIE);
    redirect("/login");
  }
  const { createSupabaseServer } = await import("@/lib/supabase/server");
  await (await createSupabaseServer()).auth.signOut();
  redirect("/login");
}

export async function demoLoginAction(fd: FormData) {
  if (!isDemoMode()) redirect("/login");
  const store = await cookies();
  store.set(DEMO_USER_COOKIE, String(fd.get("userId")), { httpOnly: true, sameSite: "lax", path: "/" });
  const next = await consumePendingInvite();
  redirect(next ?? "/");
}

// ─── Admin global ───
export async function createTournamentAction(_: FormState, fd: FormData): Promise<FormState> {
  const source = fd.get("source") === "manual" ? "manual" : "api";
  const input = {
    name: String(fd.get("name") ?? "").trim(), season: String(fd.get("season") ?? "").trim(),
    kind: (fd.get("kind") === "national" ? "national" : "club") as "club" | "national", source: source as "api" | "manual",
    apiLeagueId: source === "api" ? int(fd.get("apiLeagueId"), 0) || null : null, apiSeason: source === "api" ? int(fd.get("apiSeason"), 0) || null : null,
    hasChampion: fd.get("hasChampion") === "on", hasScorer: fd.get("hasScorer") === "on",
    accent: /^#[0-9a-f]{6}$/i.test(String(fd.get("accent"))) ? String(fd.get("accent")) : "#4a80f0",
  };
  const errs: Record<string, string> = {};
  if (input.name.length < 2) errs.name = "Poné el nombre del torneo.";
  if (!input.season) errs.season = "Poné la temporada (por ejemplo 2027 o Apertura 2027).";
  if (source === "api" && (!input.apiLeagueId || !input.apiSeason)) errs.apiLeagueId = "Elegí la competición y la temporada.";
  if (Object.keys(errs).length) return { fieldErrors: errs };
  const repo = await getRepo();
  let id: string;
  try {
    id = await repo.createTournament(input);
    if (source === "api") await repo.runSync({ tournamentId: id });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  redirect(`/admin/torneos/${id}?creado=1`);
}

export async function deleteTournamentAction(fd: FormData) {
  const id = String(fd.get("tournamentId"));
  try {
    await (await getRepo()).deleteTournament(id);
  } catch {
    redirect(`/admin/torneos/${id}?error=1`);
  }
  revalidatePath("/", "layout");
  redirect("/admin?borrado=1");
}

export async function searchLeaguesAction(q: string) {
  try {
    return { leagues: await (await getRepo()).searchLeagues(q), error: null as string | null };
  } catch (e) {
    return { leagues: [], error: errMsg(e) };
  }
}

export async function syncNowAction(fd: FormData) {
  const tid = String(fd.get("tournamentId") || "");
  const r = await (await getRepo()).runSync(tid ? { tournamentId: tid } : undefined);
  revalidatePath("/", "layout");
  return r;
}

export async function syncNowFormAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const r = await syncNowAction(fd);
    if (r.errors.length) return { error: `No se pudo actualizar: ${r.errors[0]}` };
    const mode = r.mode === "mock" ? " (modo mock)" : "";
    return { ok: true, message: r.requests === 0 ? `No había nada para pedir${mode}. ${r.notes[0] ?? ""}`.trim() : `Listo${mode}: ${plural(r.changes, { one: "1 cambio", other: "# cambios" })}${r.skippedByOverride ? `, ${plural(r.skippedByOverride, { one: "1 partido cargado a mano sin tocar", other: "# partidos cargados a mano sin tocar" })}` : ""}.${r.notes.length ? ` ${[...new Set(r.notes)].join(" ")}` : ""}` };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function setAutoSyncAction(tournamentId: string, value: boolean) {
  await (await getRepo()).updateTournament(tournamentId, { autoSync: value });
  revalidatePath(`/admin/torneos/${tournamentId}`);
}

export async function editMatchAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("matchId"));
  const status = String(fd.get("status")) as "scheduled" | "live" | "finished" | "postponed" | "cancelled";
  const hasGoals = status === "live" || status === "finished";
  const home = hasGoals ? int(fd.get("home"), -1) : null;
  const away = hasGoals ? int(fd.get("away"), -1) : null;
  if (hasGoals && (home! < 0 || away! < 0 || home! > 30 || away! > 30)) return { error: "Cargá los goles de los dos equipos (0 a 30)." };
  const k = String(fd.get("kickoff") ?? "");
  const kickoffAt = k ? fromLocalInput(k) : undefined;
  if (k && !kickoffAt) return { error: "Revisá la fecha y hora del partido." };
  try {
    await (await getRepo()).editMatch(id, { status, homeGoals: home, awayGoals: away, manualOverride: fd.get("manualOverride") === "on", kickoffAt });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Partido actualizado. Las tablas se recalcularon." };
}

export async function addMatchAction(_: FormState, fd: FormData): Promise<FormState> {
  const tournamentId = String(fd.get("tournamentId"));
  const kickoffAt = fromLocalInput(String(fd.get("kickoff") ?? ""));
  const home = String(fd.get("home") || "") || null;
  const away = String(fd.get("away") || "") || null;
  const phaseName = String(fd.get("phase") ?? "").trim();
  const errs: Record<string, string> = {};
  if (!phaseName) errs.phase = "Elegí o escribí la fase.";
  if (!kickoffAt) errs.kickoff = "Poné fecha y hora (hora de Uruguay).";
  if (home && away && home === away) errs.away = "Elegí dos equipos distintos.";
  if (Object.keys(errs).length) return { fieldErrors: errs };
  const legV = String(fd.get("leg") || "");
  try {
    await (await getRepo()).addMatch({ tournamentId, phaseName, homeTeamId: home, awayTeamId: away, placeholder: String(fd.get("placeholder") || "").trim() || null, leg: legV === "Ida" || legV === "Vuelta" ? legV : null, kickoffAt: kickoffAt! });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Partido agregado" };
}

export async function saveResultAction(_: FormState, fd: FormData): Promise<FormState> {
  const tid = String(fd.get("tournamentId"));
  const names = fd.getAll("cName").map(String);
  const candidates = names.map((name, i) => ({
    name: name.trim(), goals: int(fd.getAll("cGoals")[i], 0), assists: int(fd.getAll("cAssists")[i], 0), minutes: int(fd.getAll("cMinutes")[i], 0),
  })).filter((c) => c.name);
  try {
    await (await getRepo()).saveTournamentResult(tid, { championTeamId: String(fd.get("champion") || "") || null, candidates });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Resultado del torneo guardado. Las tablas se recalcularon." };
}

export async function setRoleAction(fd: FormData) {
  await (await getRepo()).setUserRole(String(fd.get("userId")), fd.get("role") === "admin" ? "admin" : "player");
  revalidatePath("/admin/usuarios");
}

export async function resetPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const pw = String(fd.get("password") ?? "");
  if (pw.length < 8) return { fieldErrors: { password: "Usá al menos 8 caracteres." } };
  try {
    await (await getRepo()).resetPassword(String(fd.get("userId")), pw);
  } catch (e) {
    return { error: errMsg(e) };
  }
  return { ok: true, message: "Contraseña nueva guardada. Pasásela por un canal privado." };
}

export async function startInviteLoginAction(fd: FormData) {
  const code = parseInviteInput(String(fd.get("code") ?? ""));
  if (code) (await cookies()).set("penca_invite", code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  redirect("/login");
}
