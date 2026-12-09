"use client";
import { Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

/** Botón de envío: queda habilitado (se valida al enviar) y muestra el estado mientras corre. */
export function SubmitButton({ children, pendingLabel, className = "btn btn-primary", ...rest }: { children: ReactNode; pendingLabel?: string; className?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} aria-disabled={pending} onClick={(e) => { if (pending) e.preventDefault(); }} {...rest}>
      {pending ? <Loader2 size={18} className="spin" aria-hidden="true" /> : null}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
