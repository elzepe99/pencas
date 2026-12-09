"use client";
import { useEffect } from "react";

/** Registra /sw.js (página sin conexión y notificaciones push). No cachea la app. */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const register = () => { navigator.serviceWorker.register("/sw.js").catch(() => { /* sin SW: la app anda igual */ }); };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}
