"use client";
import { useFocusInvalid } from "@/components/useFocusInvalid";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Lock, Pencil, Plus, Trash2 } from "lucide-react";
import type { Match, Team, TournamentResult } from "@/lib/data/types";
import type { MatchStatus } from "@/lib/domain/types";
import { addMatchAction, editMatchAction, saveResultAction, setAutoSyncAction, type FormState } from "@/app/actions";
import { formatWhen, toLocalInput } from "@/lib/format";
import { SubmitButton } from "@/components/SubmitButton";
import { TeamBadge } from "@/components/TeamBadge";
import { useToast } from "@/components/Toast";

const STATUS: { value: MatchStatus; label: string }[] = [
  { value: "scheduled", label: "Programado" }, { value: "live", label: "En vivo" }, { value: "finished", label: "Final" },
  { value: "postponed", label: "Postergado" }, { value: "cancelled", label: "Suspendido" },
];

function useToastState(state: FormState, onOk?: () => void) {
  const toast = useToast();
  useEffect(() => {
    if (state?.ok && state.message) { toast(state.message); onOk?.(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, toast]);
}

export function AutoSyncSwitch({ tournamentId, value }: { tournamentId: string; value: boolean }) {
  const [on, setOn] = useState(value);
  const [, start] = useTransition();
  return (
    <label className="switch-row" style={{ borderBlockStart: "1px solid var(--color-separator)" }}>
      <span>
        <span style={{ display: "block", fontWeight: 600 }}>Sincronización automática</span>
        <span className="t-caption t-secondary">Fixture cada 2 h · en vivo cada 5 min · tope diario de la API</span>
      </span>
      <span className="switch">
        <input type="checkbox" role="switch" checked={on} onChange={(e) => { const v = e.target.checked; setOn(v); start(() => setAutoSyncAction(tournamentId, v)); }} />
        <span aria-hidden="true" />
      </span>
    </label>
  );
}

export function MatchAdminRow({ m, phaseName, late }: { m: Match; phaseName: string; late: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState<FormState, FormData>(editMatchAction, null);
  const formRef = useFocusInvalid(state);
  const [status, setStatus] = useState<MatchStatus>(m.status);
  // Un resultado cargado a mano queda protegido: si no, "Actualizar" lo pisa con lo que diga la fuente.
  const [lock, setLock] = useState(m.manualOverride || m.apiFixtureId == null || m.status === "finished");
  useToastState(state, () => ref.current?.close());
  const title = `${m.home?.name ?? "A definir"} vs ${m.away?.name ?? "A definir"}`;
  return (
    <li className="card row" style={{ padding: "var(--space-3) var(--space-4)", boxShadow: late ? "inset 0 0 0 2px var(--color-warning-border)" : undefined }}>
      <span className="grow stack gap-1" style={{ minWidth: 0 }}>
        <span className="row gap-2 t-caption t-secondary" style={{ flexWrap: "wrap" }}>
          <span className="num">{formatWhen(m.kickoffAt)}</span>
          {m.manualOverride && <span className="tag tag-ink"><Lock size={12} aria-hidden="true" />Manual</span>}
          {m.status === "live" && <span className="tag tag-live">En vivo</span>}
          {late && <span className="tag tag-warning">Sin resultado</span>}
        </span>
        <span style={{ fontWeight: 600 }}>
          {m.home?.name ?? "A definir"} <span className="num">{m.result ? `${m.result.home}–${m.result.away}` : "vs"}</span> {m.away?.name ?? "A definir"}
        </span>
      </span>
      <button type="button" className="btn btn-secondary" onClick={() => ref.current?.showModal()}>
        <Pencil size={16} aria-hidden="true" />Editar<span className="sr-only"> {title}</span>
      </button>
      <dialog ref={ref} className="sheet" aria-labelledby={`t-${m.id}`}>
        <form ref={formRef} action={action} className="sheet-body" noValidate>
          <input type="hidden" name="matchId" value={m.id} />
          <div>
            <h2 id={`t-${m.id}`} className="t-title">Editar partido</h2>
            <p className="t-caption t-secondary">{phaseName}{m.leg ? ` · ${m.leg}` : ""} · {title}</p>
          </div>
          <label className="field">
            <span className="field-label">Estado</span>
            <select className="select" name="status" value={status} onChange={(e) => { const s = e.target.value as MatchStatus; setStatus(s); if (s === "finished") setLock(true); }}>
              {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          {(status === "live" || status === "finished") && (
            <fieldset className="stack gap-2">
              <legend className="field-label">Goles a los 90&apos;</legend>
              {(["home", "away"] as const).map((side) => (
                <label key={side} className="row-between">
                  <span className="row gap-2"><TeamBadge team={m[side]} size={28} /><span style={{ fontWeight: 600 }}>{m[side]?.name ?? "A definir"}</span></span>
                  <input className="input num" style={{ inlineSize: "5rem", textAlign: "center" }} type="number" inputMode="numeric" min={0} max={30} name={side} defaultValue={m.result?.[side] ?? 0} />
                </label>
              ))}
            </fieldset>
          )}
          <label className="field">
            <span className="field-label">Fecha y hora (Uruguay)</span>
            <input className="input" type="datetime-local" name="kickoff" defaultValue={toLocalInput(m.kickoffAt)} />
          </label>
          <label className="switch-row">
            <span>
              <span style={{ display: "block", fontWeight: 600 }}>No pisar con la API</span>
              <span className="t-caption t-secondary">{status === "finished" ? "Así «Actualizar» no cambia el resultado que cargaste" : "La sync deja de actualizar este partido"}</span>
            </span>
            <span className="switch"><input type="checkbox" role="switch" name="manualOverride" checked={lock} onChange={(e) => setLock(e.target.checked)} /><span aria-hidden="true" /></span>
          </label>
          {state?.error && <p className="notice notice-danger" role="alert">{state.error}</p>}
          <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-secondary" onClick={() => ref.current?.close()}>Cancelar</button>
            <SubmitButton pendingLabel="Guardando…">Guardar y recalcular tablas</SubmitButton>
          </div>
        </form>
      </dialog>
    </li>
  );
}

export function AddMatch({ tournamentId, phases, defaultPhase, teams }: { tournamentId: string; phases: string[]; defaultPhase: string; teams: Team[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState<FormState, FormData>(addMatchAction, null);
  const formRef = useFocusInvalid(state);
  useToastState(state, () => ref.current?.close());
  const fe = state?.fieldErrors ?? {};
  return (
    <>
      <button type="button" className="btn btn-secondary btn-block" onClick={() => ref.current?.showModal()}><Plus size={18} aria-hidden="true" />Agregar partido a mano</button>
      <dialog ref={ref} className="sheet" aria-labelledby="t-add">
        <form ref={formRef} action={action} className="sheet-body" noValidate>
          <input type="hidden" name="tournamentId" value={tournamentId} />
          <h2 id="t-add" className="t-title">Agregar partido</h2>
          <label className="field">
            <span className="field-label">Fase</span>
            <input className="input" name="phase" list="phases" defaultValue={defaultPhase} aria-invalid={!!fe.phase} aria-describedby={fe.phase ? "e-phase" : "h-phase"} />
            <datalist id="phases">{phases.map((p) => <option key={p} value={p} />)}</datalist>
            {fe.phase ? <span id="e-phase" className="field-error">{fe.phase}</span> : <span id="h-phase" className="field-hint">Si escribís una fase nueva, la creamos.</span>}
          </label>
          {(["home", "away"] as const).map((side) => (
            <label key={side} className="field">
              <span className="field-label">{side === "home" ? "Local" : "Visitante"}</span>
              <select className="select" name={side} defaultValue="" aria-invalid={!!fe[side]} aria-describedby={fe[side] ? `e-${side}` : undefined}>
                <option value="">A definir</option>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              {fe[side] && <span id={`e-${side}`} className="field-error">{fe[side]}</span>}
            </label>
          ))}
          <label className="field">
            <span className="field-label">Texto si el cruce no está definido <span className="t-secondary" style={{ fontWeight: 400 }}>(opcional)</span></span>
            <input className="input" name="placeholder" placeholder="Ganador PEÑ/FLA vs ganador RIV/PAL" />
          </label>
          <div className="row gap-3">
            <label className="field grow">
              <span className="field-label">Fecha y hora (Uruguay)</span>
              <input className="input" type="datetime-local" name="kickoff" aria-invalid={!!fe.kickoff} aria-describedby={fe.kickoff ? "e-ko" : undefined} />
              {fe.kickoff && <span id="e-ko" className="field-error">{fe.kickoff}</span>}
            </label>
            <label className="field">
              <span className="field-label">Partido</span>
              <select className="select" name="leg" defaultValue=""><option value="">Único</option><option>Ida</option><option>Vuelta</option></select>
            </label>
          </div>
          {state?.error && <p className="notice notice-danger" role="alert">{state.error}</p>}
          <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-secondary" onClick={() => ref.current?.close()}>Cancelar</button>
            <SubmitButton pendingLabel="Agregando…">Agregar partido</SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}

let rowSeq = 0;
const blank = () => ({ id: `r${++rowSeq}`, name: "", goals: 0, assists: 0, minutes: 0 });

export function ResultForm({ tournamentId, teams, result, hasChampion, hasScorer }: { tournamentId: string; teams: Team[]; result: TournamentResult | null; hasChampion: boolean; hasScorer: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(saveResultAction, null);
  const formRef = useFocusInvalid(state);
  useToastState(state);
  const [rows, setRows] = useState(() => (result?.candidates.length ? result.candidates.map((c) => ({ ...blank(), ...c })) : [blank()]));
  return (
    <form ref={formRef} action={action} className="card card-pad stack gap-4" noValidate>
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <p className="t-body-sm t-secondary">Cargalo cuando termine el torneo. Al guardar, se suman los puntos de campeón y goleador en todos los grupos.</p>
      {hasChampion && (
        <label className="field">
          <span className="field-label">Campeón</span>
          <select className="select" name="champion" defaultValue={result?.championTeamId ?? ""}>
            <option value="">Todavía no</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      )}
      {hasScorer && (
        <fieldset className="stack gap-2">
          <legend className="field-label">Goleadores (para el desempate)</legend>
          <p className="field-hint">Desempate: goles, después asistencias, después menos minutos por gol. Si siguen empatados, valen todos.</p>
          {rows.map((r, i) => (
            <div key={r.id} className="row gap-2" style={{ alignItems: "flex-end", flexWrap: "wrap" }}>
              <label className="field grow" style={{ minWidth: "10rem" }}><span className="t-caption">Jugador</span><input className="input" name="cName" defaultValue={r.name} /></label>
              <label className="field" style={{ inlineSize: "4.5rem" }}><span className="t-caption">Goles</span><input className="input num" type="number" inputMode="numeric" min={0} name="cGoals" defaultValue={r.goals} /></label>
              <label className="field" style={{ inlineSize: "4.5rem" }}><span className="t-caption">Asist.</span><input className="input num" type="number" inputMode="numeric" min={0} name="cAssists" defaultValue={r.assists} /></label>
              <label className="field" style={{ inlineSize: "5.5rem" }}><span className="t-caption">Minutos</span><input className="input num" type="number" inputMode="numeric" min={0} name="cMinutes" defaultValue={r.minutes} /></label>
              <button type="button" className="icon-btn" aria-label={`Quitar fila ${i + 1}`} onClick={() => setRows(rows.filter((x) => x.id !== r.id))} disabled={rows.length === 1}><Trash2 size={18} aria-hidden="true" /></button>
            </div>
          ))}
          <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => setRows([...rows, blank()])}><Plus size={16} aria-hidden="true" />Agregar jugador</button>
          {result?.topScorers.length ? <p className="t-body-sm">Goleador vigente: <strong>{result.topScorers.join(", ")}</strong></p> : null}
        </fieldset>
      )}
      {state?.error && <p className="notice notice-danger" role="alert">{state.error}</p>}
      <SubmitButton pendingLabel="Guardando…">Guardar y recalcular tablas</SubmitButton>
    </form>
  );
}
