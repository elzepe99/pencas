"use client";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Tone = "ok" | "error";
const Ctx = createContext<(msg: string, tone?: Tone) => void>(() => {});
export const useToast = () => useContext(Ctx);

/**
 * Región aria-live montada siempre (vacía), así los lectores anuncian cada mensaje.
 * Los errores quedan hasta que el usuario los cierra; los avisos de éxito se van solos.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ msg: string; tone: Tone; visible: boolean }>({ msg: "", tone: "ok", visible: false });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((msg: string, tone: Tone = "ok") => {
    if (timer.current) clearTimeout(timer.current);
    setState({ msg, tone, visible: true });
    if (tone === "ok") timer.current = setTimeout(() => setState((s) => ({ ...s, visible: false })), 3200);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="toast-region">
        <div role="status" aria-live="polite" className="sr-only">{state.visible ? state.msg : ""}</div>
        <div className="toast" data-state={state.visible ? "visible" : "hidden"} data-tone={state.tone}>
          <span className="row gap-2" aria-hidden="true">
            {state.tone === "ok" ? <CheckCircle2 size={18} strokeWidth={2.25} /> : <AlertCircle size={18} strokeWidth={2.25} />}
            <span>{state.msg}</span>
          </span>
          {state.visible && state.tone === "error" && (
            <button type="button" className="toast-close" aria-label="Cerrar aviso" onClick={() => setState((s) => ({ ...s, visible: false }))}>
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </Ctx.Provider>
  );
}
