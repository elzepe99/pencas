"use client";
import { useFocusInvalid } from "@/components/useFocusInvalid";
import { useActionState, useState, useTransition } from "react";
import { Search } from "lucide-react";
import type { LeagueOption } from "@/lib/data/types";
import { createTournamentAction, searchLeaguesAction, type FormState } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";

const ACCENTS = [
  { value: "#c99a2e", label: "Dorado" }, { value: "#2f9e62", label: "Verde" }, { value: "#4a80f0", label: "Azul" },
  { value: "#c8102e", label: "Rojo" }, { value: "#7a3fd1", label: "Violeta" },
];

export function NewTournamentForm({ catalog }: { catalog: LeagueOption[] | null }) {
  const [state, action] = useActionState<FormState, FormData>(createTournamentAction, null);
  const formRef = useFocusInvalid(state);
  const [source, setSource] = useState<"api" | "manual">("api");
  const [q, setQ] = useState("");
  const [leagues, setLeagues] = useState<LeagueOption[] | null>(catalog);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [pick, setPick] = useState<{ league: number; season: number } | null>(null);
  const [name, setName] = useState("");
  const [season, setSeason] = useState("");
  const [searching, start] = useTransition();
  const fe = state?.fieldErrors ?? {};

  function search() {
    start(async () => {
      const r = await searchLeaguesAction(q);
      setLeagues(r.leagues);
      setSearchError(r.error);
    });
  }

  // Al elegir la competición se completan nombre y temporada (se pueden cambiar después).
  function choose(l: LeagueOption, year: number) {
    setPick({ league: l.id, season: year });
    if (!catalog) return;
    setName(l.name);
    setSeason(String(year));
  }

  const nameFields = (
    <>
      <label className="field">
        <span className="field-label">Nombre</span>
        <input className="input" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Copa Libertadores" aria-invalid={!!fe.name} aria-describedby={fe.name ? "e-name" : undefined} />
        {fe.name && <span id="e-name" className="field-error">{fe.name}</span>}
      </label>
      <label className="field">
        <span className="field-label">Temporada</span>
        <input className="input" name="season" value={season} onChange={(e) => setSeason(e.target.value)} placeholder="2027 o Apertura 2027" aria-invalid={!!fe.season} aria-describedby={fe.season ? "e-season" : undefined} />
        {fe.season && <span id="e-season" className="field-error">{fe.season}</span>}
      </label>
    </>
  );

  return (
    <form ref={formRef} action={action} className="stack gap-6" noValidate>
      {!catalog && nameFields}
      <fieldset className="field">
        <legend className="field-label" style={{ marginBlockEnd: "var(--space-2)" }}>Tipo</legend>
        <div className="segmented">
          <label><input type="radio" name="kind" value="club" defaultChecked />Clubes</label>
          <label><input type="radio" name="kind" value="national" />Selecciones</label>
        </div>
      </fieldset>
      <fieldset className="field">
        <legend className="field-label" style={{ marginBlockEnd: "var(--space-2)" }}>Partidos y resultados</legend>
        <div className="segmented">
          <label><input type="radio" name="source" value="api" checked={source === "api"} onChange={() => setSource("api")} />{catalog ? "Importar de internet" : "Desde la API"}</label>
          <label><input type="radio" name="source" value="manual" checked={source === "manual"} onChange={() => setSource("manual")} />Carga manual</label>
        </div>
      </fieldset>

      {source === "api" ? (
        <fieldset className="stack gap-3">
          <legend className="field-label">{catalog ? "Competición y temporada" : "Competición en API-Football"}</legend>
          {!catalog && <><div className="row gap-2" style={{ alignItems: "stretch" }}>
            <label className="sr-only" htmlFor="q">Buscar competición</label>
            <input id="q" className="input grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Libertadores" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} />
            <button type="button" className="btn btn-secondary" onClick={search} aria-disabled={searching}><Search size={18} aria-hidden="true" />{searching ? "Buscando…" : "Buscar"}</button>
          </div>
          <p className="field-hint">Cada búsqueda gasta 1 request del plan gratis (en modo mock, ninguno).</p></>}
          {searchError && <p className="field-error" role="alert">{searchError}</p>}
          {leagues && leagues.length === 0 && <p className="t-body-sm t-secondary">No encontramos competiciones con «{q}». Probá con otro nombre.</p>}
          {leagues?.map((l) => (
            <div key={l.id} className="card card-pad stack gap-2">
              <p style={{ fontWeight: 600 }}>{l.name} <span className="t-secondary" style={{ fontWeight: 400 }}>· {l.country}{catalog ? "" : ` · liga ${l.id}`}</span></p>
              <div className="row gap-2" style={{ flexWrap: "wrap" }} role="radiogroup" aria-label={`Temporada de ${l.name}`}>
                {l.seasons.map((s) => (
                  <label key={s.year} className="option" style={{ minHeight: "var(--hit)" }}>
                    <input type="radio" name="leaguePick" checked={pick?.league === l.id && pick.season === s.year} onChange={() => choose(l, s.year)} />
                    <span className="num">{s.year}</span>{s.current && <span className="tag tag-success">Actual</span>}
                  </label>
                ))}
              </div>
            </div>
          ))}
          <input type="hidden" name="apiLeagueId" value={pick?.league ?? ""} />
          <input type="hidden" name="apiSeason" value={pick?.season ?? ""} />
          {fe.apiLeagueId && <p className="field-error" role="alert">{fe.apiLeagueId}</p>}
        </fieldset>
      ) : (
        <p className="notice">Vas a cargar fases, partidos y resultados vos desde el panel del torneo.</p>
      )}
      {catalog && nameFields}

      <fieldset>
        <legend className="field-label" style={{ marginBlockEnd: "var(--space-2)" }}>Pronósticos especiales</legend>
        <div className="card" style={{ paddingInline: "var(--space-4)" }}>
          <label className="switch-row"><span style={{ fontWeight: 600 }}>Campeón</span><span className="switch"><input type="checkbox" role="switch" name="hasChampion" defaultChecked /><span aria-hidden="true" /></span></label>
          <label className="switch-row"><span style={{ fontWeight: 600 }}>Goleador</span><span className="switch"><input type="checkbox" role="switch" name="hasScorer" defaultChecked /><span aria-hidden="true" /></span></label>
        </div>
        <p className="field-hint" style={{ marginBlockStart: "var(--space-2)" }}>Cierran con el primer partido del torneo, sin contar las fases previas.</p>
      </fieldset>

      <fieldset>
        <legend className="field-label" style={{ marginBlockEnd: "var(--space-2)" }}>Color del torneo</legend>
        <div className="row gap-2" style={{ flexWrap: "wrap" }}>
          {ACCENTS.map((a, i) => (
            <label key={a.value} className="option" style={{ minHeight: "var(--hit)" }}>
              <input type="radio" name="accent" value={a.value} defaultChecked={i === 2} />
              <span aria-hidden="true" style={{ inlineSize: 14, blockSize: 14, borderRadius: "50%", background: a.value }} />{a.label}
            </label>
          ))}
        </div>
        <p className="field-hint" style={{ marginBlockStart: "var(--space-2)" }}>Se usa solo como acento (puntos y bordes).</p>
      </fieldset>

      {state?.error && <p className="notice notice-danger" role="alert">{state.error}</p>}
      <SubmitButton className="btn btn-primary btn-lg" pendingLabel={source === "api" ? "Creando e importando…" : "Creando…"}>Crear torneo</SubmitButton>
    </form>
  );
}
