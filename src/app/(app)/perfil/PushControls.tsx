"use client";
import { useEffect, useState } from "react";
import { BellOff, BellRing, Info } from "lucide-react";
import { deletePushSubscriptionAction, savePushSubscriptionAction, sendTestPushAction } from "@/app/actions";
import { useToast } from "@/components/Toast";

type State = "loading" | "unsupported" | "ios-install" | "unconfigured" | "denied" | "off" | "on";

function base64UrlToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function detect(publicKey: string | null): State | null {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  // En iPhone/iPad el push solo existe con la app agregada a la pantalla de inicio.
  if (ios && !standalone) return "ios-install";
  if (!supported) return "unsupported";
  if (!publicKey) return "unconfigured";
  if (Notification.permission === "denied") return "denied";
  return null;
}

/** Activa o desactiva el push en este navegador. Cada dispositivo se suscribe por separado. */
export function PushControls({ publicKey }: { publicKey: string | null }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    let alive = true;
    (async () => {
      const blocked = detect(publicKey);
      if (blocked) { if (alive) setState(blocked); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      // Si ya estaba suscripto, se vuelve a guardar: así queda con la cuenta actual aunque haya cambiado.
      if (sub && Notification.permission === "granted") await savePushSubscriptionAction(sub.toJSON(), navigator.userAgent);
      if (alive) setState(sub && Notification.permission === "granted" ? "on" : "off");
    })().catch(() => { if (alive) setState("unsupported"); });
    return () => { alive = false; };
  }, [publicKey]);

  async function enable() {
    if (!publicKey || busy) return;
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) }));
      const r = await savePushSubscriptionAction(sub.toJSON(), navigator.userAgent);
      if (!r.ok) { await sub.unsubscribe(); toast(r.error ?? "No pudimos activar las notificaciones. Probá de nuevo.", "error"); return; }
      setState("on");
      toast("Notificaciones activadas en este dispositivo");
    } catch {
      toast("No pudimos activar las notificaciones. Probá de nuevo.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (busy) return;
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscriptionAction(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      toast("Notificaciones desactivadas en este dispositivo");
    } catch {
      toast("No pudimos desactivarlas. Probá de nuevo.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    if (busy) return;
    setBusy(true);
    try {
      const r = await sendTestPushAction();
      toast(r.message, r.ok ? "ok" : "error");
    } catch {
      toast("No pudimos mandar la prueba. Probá de nuevo.", "error");
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading") return <p className="notice t-caption" aria-busy="true"><span>Revisando este dispositivo…</span></p>;
  if (state === "ios-install" || state === "unsupported" || state === "unconfigured" || state === "denied") {
    const text = {
      "ios-install": "En iPhone y iPad, primero agregá Penca a la pantalla de inicio (Compartir → Agregar a inicio) y abrila desde ahí para activar las notificaciones.",
      unsupported: "Este navegador no permite notificaciones push. Probá desde Chrome, Edge, Firefox o Safari actualizados.",
      unconfigured: "Las notificaciones push todavía no están configuradas en este servidor.",
      denied: "Bloqueaste las notificaciones de Penca en este navegador. Para activarlas, permitilas desde la configuración del sitio y recargá la página.",
    }[state];
    return <p className="notice notice-warning"><Info size={18} aria-hidden="true" /><span>{text}</span></p>;
  }

  return (
    <div className="card stack gap-3" style={{ padding: "var(--space-4)" }}>
      <p className="row gap-2" style={{ fontWeight: 600 }}>
        {state === "on" ? <BellRing size={18} aria-hidden="true" /> : <BellOff size={18} aria-hidden="true" />}
        {state === "on" ? "Activadas en este dispositivo" : "Desactivadas en este dispositivo"}
      </p>
      {state === "on" ? (
        <div className="row gap-2" style={{ flexWrap: "wrap" }}>
          <button type="button" className="btn btn-secondary" onClick={test} disabled={busy} aria-disabled={busy}>Enviar prueba</button>
          <button type="button" className="btn btn-ghost" onClick={disable} disabled={busy} aria-disabled={busy}>Desactivar en este dispositivo</button>
        </div>
      ) : (
        <button type="button" className="btn btn-primary btn-block" onClick={enable} disabled={busy} aria-disabled={busy}>
          {busy ? "Activando…" : "Activar en este dispositivo"}
        </button>
      )}
    </div>
  );
}
