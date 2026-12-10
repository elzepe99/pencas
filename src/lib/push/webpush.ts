// Solo servidor (lee la clave privada VAPID). Sin "server-only" porque también lo usa scripts/sync.ts.
import webpush, { WebPushError } from "web-push";
import { runNotifications, type NotifySummary, type PushSender, type PushStore } from "./runner";

/** Claves VAPID (generalas con `npx web-push generate-vapid-keys`). Sin ellas no se manda nada. */
export function vapidConfig(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@penca.local";
  return { publicKey, privateKey, subject };
}

// Cuánto guarda el aviso el servicio de push si el teléfono está apagado: el de cierre vence enseguida, un resultado sirve igual más tarde.
const HOUR = 60 * 60;

/** Sender real con Web Push. Devuelve null si faltan las claves VAPID. */
export function createWebPushSender(): PushSender | null {
  const cfg = vapidConfig();
  if (!cfg) return null;
  const options = { vapidDetails: cfg, urgency: "normal" as const, timeout: 10_000 };
  return async (sub, payload) => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { ...options, TTL: payload.tag === "before-close" ? HOUR : 12 * HOUR });
      return "ok";
    } catch (e) {
      if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return "gone";
      console.error("[push]", e instanceof WebPushError ? `${e.statusCode} ${e.body}` : e);
      return "error";
    }
  };
}

/** Corre los avisos si hay claves VAPID. Nunca hace fallar la sync: los errores quedan en el log. */
export async function notifyIfConfigured(store: PushStore): Promise<NotifySummary | null> {
  const send = createWebPushSender();
  if (!send) return null;
  try {
    return await runNotifications({ store, send });
  } catch (e) {
    console.error("[push] no se pudieron mandar los avisos:", e);
    return null;
  }
}
