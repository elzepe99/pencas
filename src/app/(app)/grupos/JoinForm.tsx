"use client";
import { useFocusInvalid } from "@/components/useFocusInvalid";
import { useActionState } from "react";
import { joinGroupAction, type FormState } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";

export function JoinForm() {
  const [state, action] = useActionState<FormState, FormData>(joinGroupAction, null);
  const formRef = useFocusInvalid(state);
  const err = state?.fieldErrors?.code;
  return (
    <form ref={formRef} action={action} className="card card-pad stack gap-3" noValidate>
      <label className="field">
        <span className="field-label">Unirme con código o link</span>
        <span className="row gap-2" style={{ alignItems: "stretch" }}>
          <input className="input input-code grow" name="code" placeholder="AMIG-24" autoCapitalize="characters" autoComplete="off" spellCheck={false}
            aria-invalid={!!err} aria-describedby={err ? "e-code" : "h-code"} />
          <SubmitButton className="btn btn-secondary" pendingLabel="Buscando…">Unirme</SubmitButton>
        </span>
        {err ? <span id="e-code" className="field-error" role="alert">{err}</span> : <span id="h-code" className="field-hint">Si te pasaron un link, abrilo y entrás directo.</span>}
      </label>
    </form>
  );
}
