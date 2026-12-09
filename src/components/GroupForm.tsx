"use client";
import { useFocusInvalid } from "@/components/useFocusInvalid";
import { useActionState, useEffect, useState, type CSSProperties } from "react";
import { Minus, Plus } from "lucide-react";
import type { ScoringConfig } from "@/lib/domain/types";
import type { Tournament } from "@/lib/data/types";
import { createGroupAction, updateGroupAction, type FormState } from "@/app/actions";
import { SubmitButton } from "./SubmitButton";
import { useToast } from "./Toast";
import { statusLabel } from "@/lib/tournaments";

function PointsRow({ name, label, hint, value, onChange }: { name: string; label: string; hint?: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="num-row">
      <div>
        <div style={{ fontWeight: 600 }} id={`l-${name}`}>{label}</div>
        {hint && <div className="t-caption t-secondary">{hint}</div>}
      </div>
      <div className="stepper" role="group" aria-labelledby={`l-${name}`}>
        <input type="hidden" name={name} value={value} />
        <button type="button" aria-label={`Restar un punto a ${label}`} onClick={() => onChange(Math.max(0, value - 1))} disabled={value === 0}><Minus size={20} aria-hidden="true" /></button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={`Sumar un punto a ${label}`} onClick={() => onChange(Math.min(100, value + 1))}><Plus size={20} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

export function GroupForm(p: {
  mode: "create" | "edit";
  tournaments: Tournament[];
  defaults: { groupId?: string; tournamentId: string; name: string; prize: string; scoring: ScoringConfig };
}) {
  const [state, action] = useActionState<FormState, FormData>(p.mode === "create" ? createGroupAction : updateGroupAction, null);
  const formRef = useFocusInvalid(state);
  const toast = useToast();
  const [s, setS] = useState(p.defaults.scoring);
  const [tid, setTid] = useState(p.defaults.tournamentId);
  const t = p.tournaments.find((x) => x.id === tid);
  const fe = state?.fieldErrors ?? {};
  useEffect(() => { if (state?.ok && state.message) toast(state.message); }, [state, toast]);

  return (
    <form ref={formRef} action={action} className="stack gap-6" noValidate>
      {p.defaults.groupId && <input type="hidden" name="groupId" value={p.defaults.groupId} />}
      <label className="field">
        <span className="field-label">Nombre del grupo</span>
        <input className="input" name="name" defaultValue={p.defaults.name} maxLength={60} placeholder="Los del fútbol 5" aria-invalid={!!fe.name} aria-describedby={fe.name ? "e-name" : undefined} />
        {fe.name && <span id="e-name" className="field-error">{fe.name}</span>}
      </label>

      <fieldset className="field">
        <legend className="field-label" style={{ marginBlockEnd: "var(--space-2)" }}>Torneo</legend>
        {p.mode === "edit" ? (
          <>
            <input type="hidden" name="tournamentId" value={tid} />
            <p className="t-body-sm">{t?.name} {t?.season}</p>
            <p className="field-hint">El torneo no se cambia después de crear el grupo.</p>
          </>
        ) : (
          <div className="option-list">
            {p.tournaments.filter((x) => x.status !== "finished").map((x) => (
              <label key={x.id} className="option" style={{ "--accent-color": x.accent } as CSSProperties}>
                <input type="radio" name="tournamentId" value={x.id} checked={tid === x.id} onChange={() => setTid(x.id)} />
                <span className="dot" aria-hidden="true" style={{ inlineSize: 10, blockSize: 10, borderRadius: "50%", background: x.accent }} />
                <span className="grow" style={{ fontWeight: 600 }}>{x.name} {x.season}</span>
                <span className={`tag ${x.status === "live" ? "tag-success" : "tag-accent"}`}>{statusLabel[x.status]}</span>
              </label>
            ))}
          </div>
        )}
        {fe.tournamentId && <span id="e-tid" className="field-error" role="alert">{fe.tournamentId}</span>}
      </fieldset>

      <label className="field">
        <span className="field-label">Premio <span className="t-secondary" style={{ fontWeight: 400 }}>(opcional)</span></span>
        <textarea className="textarea" name="prize" defaultValue={p.defaults.prize} maxLength={280} rows={2} placeholder="El último paga el asado" aria-describedby="h-prize" />
        <span id="h-prize" className="field-hint">Solo se muestra en el grupo. La app no maneja plata.</span>
      </label>

      <fieldset>
        <legend className="field-label" style={{ marginBlockEnd: "var(--space-2)" }}>Puntaje</legend>
        <div className="card" style={{ paddingInline: "var(--space-4)" }}>
          <PointsRow name="exact" label="Resultado exacto" value={s.exact} onChange={(v) => setS({ ...s, exact: v })} />
          <PointsRow name="outcome" label="Ganador o empate" hint="Sin acertar el resultado" value={s.outcome} onChange={(v) => setS({ ...s, outcome: v })} />
          {(t?.hasChampion ?? true) ? <PointsRow name="champion" label="Campeón" hint="Se suma al final del torneo" value={s.champion} onChange={(v) => setS({ ...s, champion: v })} /> : <input type="hidden" name="champion" value={s.champion} />}
          {(t?.hasScorer ?? true) ? <PointsRow name="scorer" label="Goleador" hint="Se suma al final del torneo" value={s.scorer} onChange={(v) => setS({ ...s, scorer: v })} /> : <input type="hidden" name="scorer" value={s.scorer} />}
        </div>
        <p className="field-hint" style={{ marginBlockStart: "var(--space-2)" }}>
          No es acumulativo: el exacto da solo sus puntos. {p.mode === "edit" ? "Si lo cambiás, la tabla se recalcula con todos los partidos jugados." : "Lo podés cambiar después; la tabla se recalcula."}
        </p>
        {s.exact < s.outcome && <p className="field-error" role="alert">El exacto tiene que valer al menos lo mismo que acertar el ganador.</p>}
      </fieldset>

      {state?.error && <p className="notice notice-danger" role="alert">{state.error}</p>}
      <SubmitButton className="btn btn-primary btn-lg" pendingLabel="Guardando…">{p.mode === "create" ? "Crear grupo" : "Guardar cambios"}</SubmitButton>
    </form>
  );
}
