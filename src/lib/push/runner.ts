import { planNotifications, BEFORE_CLOSE_WINDOW_MIN, RESULT_MAX_AGE_MIN, RESULT_WINDOW_MIN, type NotificationKind, type PlanInput, type PushPayload } from "./plan";

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Resultado de mandar un push: "gone" = la suscripción ya no existe (404/410) y hay que borrarla. */
export type SendResult = "ok" | "gone" | "error";
export type PushSender = (sub: PushSubscriptionRecord, payload: PushPayload) => Promise<SendResult>;

/** Lo que el envío de avisos necesita de la base (Supabase con service role, o el demo en memoria). */
export interface PushStore {
  /** Estado para planear: partidos entre `from` y `to` (por kickoff), los terminados solo si el resultado se cargó desde `resultSince`, y usuarios con suscripción. */
  loadState(range: { from: Date; to: Date; resultSince: Date }): Promise<Omit<PlanInput, "now"> & { subscriptions: Map<string, PushSubscriptionRecord[]> }>;
  markSent(marks: { userId: string; kind: NotificationKind; matchId: string }[]): Promise<void>;
  removeSubscription(endpoint: string): Promise<void>;
}

export interface NotifySummary {
  messages: number;
  delivered: number;
  failed: number;
  removed: number;
}

export async function runNotifications(opts: { store: PushStore; send: PushSender; now?: Date }): Promise<NotifySummary> {
  const now = opts.now ?? new Date();
  const state = await opts.store.loadState({
    from: new Date(now.getTime() - RESULT_MAX_AGE_MIN * 60_000),
    resultSince: new Date(now.getTime() - RESULT_WINDOW_MIN * 60_000),
    to: new Date(now.getTime() + BEFORE_CLOSE_WINDOW_MIN * 60_000),
  });
  const messages = planNotifications({ ...state, now });
  const summary: NotifySummary = { messages: messages.length, delivered: 0, failed: 0, removed: 0 };
  const marks: { userId: string; kind: NotificationKind; matchId: string }[] = [];

  for (const msg of messages) {
    const subs = state.subscriptions.get(msg.userId) ?? [];
    let ok = 0, gone = 0;
    for (const sub of subs) {
      const r = await opts.send(sub, msg.payload).catch((): SendResult => "error");
      if (r === "ok") ok++;
      else if (r === "gone") { gone++; await opts.store.removeSubscription(sub.endpoint); summary.removed++; }
      else summary.failed++;
    }
    summary.delivered += ok;
    // Se marca si llegó a algún dispositivo o si no queda ninguno vivo. Si todo falló por un error
    // transitorio, se reintenta en la próxima corrida (las ventanas de tiempo lo acotan).
    if (ok > 0 || gone === subs.length) marks.push(...msg.marks.map((m) => ({ userId: msg.userId, ...m })));
  }
  if (marks.length) await opts.store.markSent(marks);
  return summary;
}
