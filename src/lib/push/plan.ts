import { outcomeOf } from "@/lib/domain/scoring";
import type { Score } from "@/lib/domain/types";
import { formatTime, plural } from "@/lib/format";

// Decide qué notificaciones push mandar en una corrida del cron (cada 5 min).
// Es puro: recibe el estado y devuelve los mensajes + las marcas para no repetirlos.
// Que dependa de ventanas de tiempo (y no de eventos) hace que una corrida perdida
// o un resultado cargado a mano se avisen igual en la corrida siguiente.

export type NotificationKind = "before_close" | "result";

/** Se avisa si un partido sin pronóstico arranca dentro de esta ventana. */
export const BEFORE_CLOSE_WINDOW_MIN = 60;
/** Se avisa un resultado si se cargó hace menos de esto, aunque el partido haya sido antes: el admin actualiza cuando puede. */
export const RESULT_WINDOW_MIN = 6 * 60;
/** Partidos más viejos que esto no se avisan (por ejemplo, al importar un torneo ya empezado). */
export const RESULT_MAX_AGE_MIN = 7 * 24 * 60;
/** Con más resultados que esto en una corrida, van todos juntos en un solo aviso. */
export const MAX_RESULT_MESSAGES = 3;

export interface PlanMatchInput {
  id: string;
  tournamentId: string;
  kickoffAt: string | null;
  status: "scheduled" | "live" | "finished" | "postponed" | "cancelled";
  home: number | null;
  away: number | null;
  /** Cuándo se cargó el resultado. */
  resultAt: string | null;
  homeName: string | null;
  awayName: string | null;
}

export interface PlanUserInput {
  id: string;
  notifyBeforeClose: boolean;
  notifyResults: boolean;
}

export interface PlanInput {
  now: Date;
  matches: PlanMatchInput[];
  /** Solo usuarios con al menos una suscripción push. */
  users: PlanUserInput[];
  /** Torneos en los que cada usuario está en al menos un grupo. */
  tournamentsByUser: Map<string, Set<string>>;
  /** Pronósticos: clave `${userId}:${matchId}`. */
  predictions: Map<string, Score>;
  /** Avisos ya mandados: clave `${userId}:${kind}:${matchId}`. */
  sent: Set<string>;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export interface PlannedMessage {
  userId: string;
  payload: PushPayload;
  marks: { kind: NotificationKind; matchId: string }[];
}

export const sentKey = (userId: string, kind: NotificationKind, matchId: string) => `${userId}:${kind}:${matchId}`;
export const predKey = (userId: string, matchId: string) => `${userId}:${matchId}`;

const vs = (m: PlanMatchInput) => `${m.homeName ?? "A definir"} – ${m.awayName ?? "A definir"}`;
const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : NaN);

export function planNotifications(input: PlanInput): PlannedMessage[] {
  const now = input.now.getTime();
  const closing = input.matches
    .filter((m) => m.status === "scheduled" && m.homeName && m.awayName)
    .filter((m) => { const k = ms(m.kickoffAt); return k > now && k - now <= BEFORE_CLOSE_WINDOW_MIN * 60_000; })
    .sort((a, b) => ms(a.kickoffAt) - ms(b.kickoffAt));
  const finished = input.matches
    .filter((m) => m.status === "finished" && m.home != null && m.away != null)
    .filter((m) => { const k = ms(m.kickoffAt); return k <= now && now - k <= RESULT_MAX_AGE_MIN * 60_000 && now - ms(m.resultAt) <= RESULT_WINDOW_MIN * 60_000; })
    .sort((a, b) => ms(a.kickoffAt) - ms(b.kickoffAt));

  const out: PlannedMessage[] = [];
  for (const u of input.users) {
    const mine = input.tournamentsByUser.get(u.id);
    if (!mine?.size) continue;

    if (u.notifyBeforeClose) {
      const missing = closing.filter((m) => mine.has(m.tournamentId) && !input.predictions.has(predKey(u.id, m.id)) && !input.sent.has(sentKey(u.id, "before_close", m.id)));
      if (missing.length) out.push({ userId: u.id, payload: beforeClosePayload(missing), marks: missing.map((m) => ({ kind: "before_close", matchId: m.id })) });
    }

    if (u.notifyResults) {
      const done = finished.filter((m) => mine.has(m.tournamentId) && !input.sent.has(sentKey(u.id, "result", m.id)));
      if (done.length > MAX_RESULT_MESSAGES) {
        out.push({ userId: u.id, payload: resultsSummaryPayload(done, u.id, input.predictions), marks: done.map((m) => ({ kind: "result", matchId: m.id })) });
      } else {
        for (const m of done) out.push({ userId: u.id, payload: resultPayload(m, input.predictions.get(predKey(u.id, m.id))), marks: [{ kind: "result", matchId: m.id }] });
      }
    }
  }
  return out;
}

function beforeClosePayload(missing: PlanMatchInput[]): PushPayload {
  const first = missing[0];
  const sameTournament = missing.every((m) => m.tournamentId === first.tournamentId);
  const url = sameTournament ? `/partidos?t=${first.tournamentId}` : "/";
  if (missing.length === 1) {
    return { title: "Te falta un pronóstico", body: `${vs(first)} cierra a las ${formatTime(first.kickoffAt)}. Pronosticá antes de que empiece.`, url, tag: "before-close" };
  }
  return {
    title: `Te faltan ${missing.length} ${plural(missing.length, { one: "pronóstico", other: "pronósticos" })}`,
    body: `El primero, ${vs(first)}, cierra a las ${formatTime(first.kickoffAt)}.`,
    url,
    tag: "before-close",
  };
}

function verdict(pred: Score | undefined, m: PlanMatchInput): string {
  if (!pred) return "No lo pronosticaste.";
  const o = outcomeOf(pred, { home: m.home!, away: m.away! });
  const p = `${pred.home}–${pred.away}`;
  if (o === "exact") return `Pusiste ${p}: ¡resultado exacto!`;
  if (o === "outcome") return `Pusiste ${p}: acertaste el ganador.`;
  return `Pusiste ${p}: esta vez no sumaste.`;
}

function resultPayload(m: PlanMatchInput, pred: Score | undefined): PushPayload {
  return {
    title: `Final: ${m.homeName} ${m.home}–${m.away} ${m.awayName}`,
    body: `${verdict(pred, m)} Mirá cómo quedó la tabla.`,
    url: `/partidos/${m.id}`,
    tag: `result-${m.id}`,
  };
}

function resultsSummaryPayload(done: PlanMatchInput[], userId: string, preds: Map<string, Score>): PushPayload {
  let exact = 0, outcome = 0;
  for (const m of done) {
    const o = outcomeOf(preds.get(predKey(userId, m.id)), { home: m.home!, away: m.away! });
    if (o === "exact") exact++;
    else if (o === "outcome") outcome++;
  }
  const parts = [
    exact ? `${exact} ${plural(exact, { one: "exacto", other: "exactos" })}` : null,
    outcome ? `${outcome} ${plural(outcome, { one: "ganador", other: "ganadores" })}` : null,
  ].filter(Boolean);
  return {
    title: `Terminaron ${done.length} partidos`,
    body: parts.length ? `Acertaste ${parts.join(" y ")}. Mirá cómo quedó la tabla.` : "Esta vez no sumaste. Mirá cómo quedó la tabla.",
    url: "/grupos",
    tag: "results",
  };
}
