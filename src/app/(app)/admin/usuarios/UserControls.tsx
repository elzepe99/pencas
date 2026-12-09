"use client";
import { useActionState, useEffect, useRef } from "react";
import { KeyRound, Search } from "lucide-react";
import { resetPasswordAction, type FormState } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { useToast } from "@/components/Toast";

export function UserSearch({ q }: { q: string }) {
  return (
    <form role="search" className="row gap-2" style={{ alignItems: "stretch" }}>
      <label className="sr-only" htmlFor="uq">Buscar por nombre, usuario o email</label>
      <input id="uq" name="q" className="input grow" defaultValue={q} placeholder="Buscar por nombre, usuario o email" type="search" />
      <button className="btn btn-secondary" type="submit"><Search size={18} aria-hidden="true" />Buscar</button>
    </form>
  );
}

export function ResetPassword({ userId, name }: { userId: string; name: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState<FormState, FormData>(resetPasswordAction, null);
  const toast = useToast();
  useEffect(() => { if (state?.ok && state.message) { toast(state.message); ref.current?.close(); } }, [state, toast]);
  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => ref.current?.showModal()}><KeyRound size={16} aria-hidden="true" />Resetear<span className="sr-only"> contraseña de {name}</span></button>
      <dialog ref={ref} className="sheet" aria-labelledby={`rp-${userId}`}>
        <form action={action} className="sheet-body" noValidate>
          <input type="hidden" name="userId" value={userId} />
          <h2 id={`rp-${userId}`} className="t-title">Contraseña nueva para {name}</h2>
          <label className="field">
            <span className="field-label">Contraseña nueva</span>
            <input className="input" name="password" type="text" autoComplete="off" aria-invalid={!!state?.fieldErrors?.password} aria-describedby="h-pw" />
            <span id="h-pw" className={state?.fieldErrors?.password ? "field-error" : "field-hint"}>{state?.fieldErrors?.password ?? "Al menos 8 caracteres. Pasásela por un canal privado."}</span>
          </label>
          {state?.error && <p className="notice notice-danger" role="alert">{state.error}</p>}
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => ref.current?.close()}>Cancelar</button>
            <SubmitButton pendingLabel="Guardando…">Guardar contraseña</SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}
