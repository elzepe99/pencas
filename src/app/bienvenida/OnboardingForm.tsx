"use client";
import { useFocusInvalid } from "@/components/useFocusInvalid";
import { useActionState } from "react";
import { onboardingAction, type FormState } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const [state, action] = useActionState<FormState, FormData>(onboardingAction, null);
  const formRef = useFocusInvalid(state);
  const err = state?.fieldErrors?.name;
  return (
    <form ref={formRef} action={action} className="card card-pad stack gap-4" noValidate>
      <label className="field">
        <span className="field-label">Nombre para mostrar</span>
        <input className="input" name="name" defaultValue={defaultName} autoComplete="nickname" maxLength={40} aria-invalid={!!err} aria-describedby={err ? "e-name" : undefined} />
        {err && <span id="e-name" className="field-error">{err}</span>}
      </label>
      <SubmitButton className="btn btn-primary btn-lg" pendingLabel="Guardando…">Empezar a jugar</SubmitButton>
    </form>
  );
}
