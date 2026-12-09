"use client";
import { useActionState, useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { syncNowFormAction, type FormState } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { useToast } from "@/components/Toast";

export function SyncButton({ tournamentId, label, hint }: { tournamentId?: string; label: string; hint?: string }) {
  const [state, action] = useActionState<FormState, FormData>(syncNowFormAction, null);
  const toast = useToast();
  useEffect(() => { if (state?.message) toast(state.message); else if (state?.error) toast(state.error, "error"); }, [state, toast]);
  return (
    <form action={action} className="stack gap-2">
      {tournamentId && <input type="hidden" name="tournamentId" value={tournamentId} />}
      <SubmitButton className="btn btn-secondary" pendingLabel="Sincronizando…"><RefreshCw size={18} aria-hidden="true" />{label}</SubmitButton>
      {hint && <p className="field-hint">{hint}</p>}
    </form>
  );
}
