"use client";
import { useFocusInvalid } from "@/components/useFocusInvalid";
import { useActionState, useEffect, useState } from "react";
import { Lock, Trophy } from "lucide-react";
import type { Team, TournamentResult } from "@/lib/data/types";
import { saveSpecialAction, type FormState } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { TeamBadge } from "@/components/TeamBadge";
import { useToast } from "@/components/Toast";

export function SpecialsForm(p: {
  tournamentId: string; open: boolean; teams: Team[]; suggestions: string[]; hasChampion: boolean; hasScorer: boolean;
  champion: string | null; scorer: string | null; result: TournamentResult | null;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveSpecialAction, null);
  const formRef = useFocusInvalid(state);
  const toast = useToast();
  useEffect(() => { if (state?.ok && state.message) toast(state.message); else if (state?.error) toast(state.error, "error"); }, [state, toast]);
  const inList = !p.scorer || p.suggestions.includes(p.scorer);
  const [scorerChoice, setScorerChoice] = useState(p.scorer ? (inList ? p.scorer : "__otro") : "");
  const options = p.suggestions;

  return (
    <form ref={formRef} action={action} className="stack gap-6" noValidate>
      <input type="hidden" name="tournamentId" value={p.tournamentId} />
      {!p.open && (
        <p className="notice"><Lock size={18} aria-hidden="true" />Ya no se puede cambiar. {p.result?.championTeamId || p.result?.topScorers.length ? "El admin ya cargó el resultado del torneo." : ""}</p>
      )}
      {p.hasChampion && (
        <fieldset className="stack gap-3">
          <legend className="section-head t-label" style={{ inlineSize: "100%" }}>Campeón</legend>
          {p.teams.length === 0 ? <p className="t-body-sm t-secondary">Todavía no hay equipos cargados.</p> : (
            <div className="option-grid">
              {p.teams.map((t) => (
                <label key={t.id} className="option">
                  <input type="radio" name="champion" value={t.id} defaultChecked={p.champion === t.id} disabled={!p.open} />
                  <TeamBadge team={t} size={40} />
                  <span>{t.name}</span>
                  {p.result?.championTeamId === t.id && <span className="tag tag-gold"><Trophy size={12} aria-hidden="true" />Campeón</span>}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}
      {p.hasScorer && (
        <fieldset className="stack gap-3">
          <legend className="section-head t-label" style={{ inlineSize: "100%" }}>Goleador</legend>
          <div className="option-list">
            {options.map((s) => (
              <label key={s} className="option">
                <input type="radio" name="scorer" value={s} checked={scorerChoice === s} onChange={() => setScorerChoice(s)} disabled={!p.open} />
                <span className="grow" style={{ fontWeight: 600 }}>{s}</span>
              </label>
            ))}
            <label className="option">
              <input type="radio" name="scorer" value="__otro" checked={scorerChoice === "__otro"} onChange={() => setScorerChoice("__otro")} disabled={!p.open} />
              <span className="grow" style={{ fontWeight: 600 }}>Otro jugador</span>
            </label>
          </div>
          {scorerChoice === "__otro" && (
            <label className="field">
              <span className="field-label">Nombre del jugador</span>
              <input className="input" name="scorerOther" defaultValue={inList ? "" : p.scorer ?? ""} placeholder="Facundo Torres" disabled={!p.open} maxLength={60}
                aria-invalid={!!state?.fieldErrors?.scorerOther} aria-describedby={state?.fieldErrors?.scorerOther ? "e-other" : "h-other"} />
              {state?.fieldErrors?.scorerOther ? <span id="e-other" className="field-error">{state.fieldErrors.scorerOther}</span>
                : <span id="h-other" className="field-hint">Escribilo como sale en los medios; comparamos sin tildes ni mayúsculas.</span>}
            </label>
          )}
          {p.result?.topScorers.length ? <p className="t-body-sm">Goleador del torneo: <strong>{p.result.topScorers.join(", ")}</strong></p> : null}
        </fieldset>
      )}
      {p.open && <SubmitButton className="btn btn-primary btn-lg" pendingLabel="Guardando…">Guardar campeón y goleador</SubmitButton>}
    </form>
  );
}
