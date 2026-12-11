"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { CheckCircle2, ChevronRight, CircleDashed, Clock3, Lock, Minus, Plus, Save, Target } from "lucide-react";
import type { Match } from "@/lib/data/types";
import type { Score } from "@/lib/domain/types";
import { isAwaitingResult, isClosingSoon, isPredictionOpen, timeLeftLabel } from "@/lib/domain/lock";
import { outcomeOf } from "@/lib/domain/scoring";
import { daysToFold } from "@/lib/domain/fold";
import { dayGroupKey, formatDayHeading, formatWhen, plural } from "@/lib/format";
import { savePredictionsAction } from "@/app/actions";
import { browserStorage, clearDrafts, parseDrafts, readDraftsRaw, storeDraft, subscribeDrafts, type Draft } from "@/lib/drafts";
import { TeamBadge } from "./TeamBadge";
import { useToast } from "./Toast";

export function PredictionBoard({ matches, saved, now, userId, groupByDay = true, showDay = false, emptyText }: {
  matches: Match[];
  saved: Record<string, Score>;
  now: string;
  /** Para guardar los borradores en el teléfono, separados por usuario. */
  userId: string;
  groupByDay?: boolean;
  showDay?: boolean;
  emptyText?: string;
}) {
  const nowDate = useMemo(() => new Date(now), [now]);
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [typed, setTyped] = useState<Record<string, Draft>>({});
  const [closedNow, setClosedNow] = useState<Set<string>>(new Set());

  // Los borradores quedan en el teléfono: si cambiás de pantalla y volvés, siguen ahí.
  // En el servidor no hay teléfono: la página sale sin borradores y React los suma apenas carga.
  const storedRaw = useSyncExternalStore(subscribeDrafts, () => { const s = browserStorage(); return s ? readDraftsRaw(s, userId) : ""; }, () => "");
  const drafts = useMemo(() => ({ ...parseDrafts(storedRaw), ...typed }), [storedRaw, typed]);

  const openIds = useMemo(() => new Set(matches.filter((m) => !closedNow.has(m.id) && isPredictionOpen({ kickoffAt: m.kickoffAt, status: m.status, homeTeamId: m.home?.id ?? null, awayTeamId: m.away?.id ?? null }, nowDate)).map((m) => m.id)), [matches, nowDate, closedNow]);

  const valueOf = (id: string): Draft => drafts[id] ?? (saved[id] ? { ...saved[id] } : { home: null, away: null });
  const isDirty = (id: string) => {
    const d = drafts[id];
    if (!d || d.home == null || d.away == null) return false;
    const s = saved[id];
    return !s || s.home !== d.home || s.away !== d.away;
  };
  const dirtyIds = Object.keys(drafts).filter((id) => openIds.has(id) && isDirty(id));
  const incompleteIds = Object.entries(drafts).filter(([id, d]) => openIds.has(id) && (d.home == null) !== (d.away == null)).map(([id]) => id);
  const incomplete = incompleteIds.length;
  const im = matches.find((m) => m.id === incompleteIds[0]);
  const incompleteName = im ? `${im.home?.name} vs ${im.away?.name}` : "";
  const statusText = dirtyIds.length ? plural(dirtyIds.length, { one: "1 cambio sin guardar", other: "# cambios sin guardar" }) : incomplete ? `Falta un gol en ${incompleteName}` : "";

  function set(id: string, side: "home" | "away", v: number) {
    const next = { ...valueOf(id), [side]: Math.max(0, Math.min(30, v)) };
    setTyped((p) => ({ ...p, [id]: next }));
    const s = browserStorage();
    if (s) storeDraft(s, userId, id, next);
  }

  function save() {
    const items = dirtyIds.map((id) => ({ matchId: id, home: drafts[id].home!, away: drafts[id].away! }));
    start(async () => {
      const r = await savePredictionsAction(items);
      if (r.error) { toast(r.error, "error"); return; }
      setTyped((p) => { const n = { ...p }; for (const id of r.saved) delete n[id]; return n; });
      const s = browserStorage();
      if (s) clearDrafts(s, userId, [...r.saved, ...r.closed]);
      if (r.closed.length) {
        setClosedNow((s) => new Set([...s, ...r.closed]));
        toast(plural(r.closed.length, { one: "Un partido ya había empezado y no se guardó.", other: "# partidos ya habían empezado y no se guardaron." }), "error");
      } else {
        toast(plural(r.saved.length, { one: "Pronóstico guardado", other: "# pronósticos guardados" }));
      }
      router.refresh();
    });
  }

  if (!matches.length) return emptyText ? <p className="empty t-body-sm t-secondary">{emptyText}</p> : null;

  const groups: { key: string; label: string; list: Match[] }[] = [];
  for (const m of matches) {
    const key = groupByDay ? dayGroupKey(m.kickoffAt) : "all";
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, label: formatDayHeading(m.kickoffAt, nowDate), list: [] }));
    g.list.push(m);
  }

  // Fases largas: los días ya jugados van plegados arriba (menos el último), así la lista arranca cerca de lo que falta.
  const isDone = (m: Match) => (m.status === "finished" && !!m.result) || m.status === "cancelled" || m.status === "postponed";
  const fold = groupByDay ? daysToFold(groups.map((g) => g.list), isDone) : 0;
  const folded = groups.slice(0, fold).reduce((a, g) => a + g.list.length, 0);
  const day = (g: (typeof groups)[number]) => (
    <section key={g.key} className="list-gap" aria-label={groupByDay ? g.label : undefined} style={{ marginBlockEnd: "var(--space-6)" }}>
      {groupByDay && <h2 className="section-head t-label">{g.label}</h2>}
      {g.list.map((m) => (
        <MatchCard
          key={m.id} m={m} now={nowDate} open={openIds.has(m.id)} value={valueOf(m.id)} saved={saved[m.id]} dirty={isDirty(m.id)}
          showDay={showDay} onChange={(side, v) => set(m.id, side, v)}
        />
      ))}
    </section>
  );

  return (
    <div>
      <p role="status" className="sr-only">{statusText}</p>
      {fold > 0 && (
        <details className="played-days">
          <summary className="btn btn-secondary btn-block">
            <span className="if-closed">{plural(folded, { one: "Ver 1 partido jugado antes", other: "Ver los # partidos jugados antes" })}</span>
            <span className="if-open">Ocultar los partidos jugados antes</span>
          </summary>
          <div className="played-days-list">{groups.slice(0, fold).map(day)}</div>
        </details>
      )}
      {groups.slice(fold).map(day)}
      {(dirtyIds.length > 0 || incomplete > 0) && (
        <div className="savebar">
          <p className="grow t-body-sm">
            {dirtyIds.length > 0 ? plural(dirtyIds.length, { one: "1 cambio sin guardar", other: "# cambios sin guardar" }) : `Falta un gol en ${incompleteName}`}
            {incomplete > 0 && dirtyIds.length > 0 && <span className="t-secondary"> · {plural(incomplete, { one: "1 incompleto", other: "# incompletos" })}</span>}
          </p>
          {dirtyIds.length > 0 && (
            <button type="button" className="btn btn-primary" onClick={() => { if (!pending) save(); }} aria-disabled={pending}>
              <Save size={18} aria-hidden="true" />
              {pending ? "Guardando…" : plural(dirtyIds.length, { one: "Guardar 1 pronóstico", other: "Guardar # pronósticos" })}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function MatchCard({ m, now, open, value, saved, dirty, showDay, onChange }: {
  m: Match; now: Date; open: boolean; value: Draft; saved?: Score; dirty: boolean; showDay: boolean; onChange: (side: "home" | "away", v: number) => void;
}) {
  const tbd = !m.home || !m.away;
  const when = `${formatWhen(m.kickoffAt, now, showDay)}${m.leg ? ` · ${m.leg}` : ""}`;
  // Sin horario todavía no se puede pronosticar, pero tampoco está cerrado: abre cuando se confirme.
  const noTime = !tbd && !m.kickoffAt && m.status === "scheduled";
  const closed = !open && !tbd && !noTime && m.status !== "postponed" && m.status !== "cancelled";
  const outcome = m.status === "finished" ? outcomeOf(saved, m.result) : null;
  const titleId = `m-${m.id}`;

  let status: React.ReactNode = null;
  if (isAwaitingResult({ kickoffAt: m.kickoffAt, status: m.status, hasResult: !!m.result }, now)) status = <span className="tag tag-warning"><Clock3 size={14} aria-hidden="true" />Falta el resultado</span>;
  else if (m.status === "live") status = <span className="tag tag-live"><span className="live-dot" aria-hidden="true" />En vivo{m.elapsed ? ` ${m.elapsed}'` : ""}</span>;
  else if (m.status === "finished") status = <span className="tag">Final</span>;
  else if (m.status === "postponed") status = <span className="tag tag-warning">Postergado</span>;
  else if (m.status === "cancelled") status = <span className="tag">Suspendido</span>;
  else if (tbd) status = <span className="tag">A definir</span>;
  else if (noTime) status = null; // ya lo dicen el horario y el pie de la tarjeta
  else if (open && m.kickoffAt) status = (
    <span className={`tag ${isClosingSoon(m.kickoffAt, now) ? "tag-warning" : "tag-accent"}`}>
      <Clock3 size={14} aria-hidden="true" /><span className="sr-only">Cierra en</span>{timeLeftLabel(m.kickoffAt, now)}
    </span>
  );
  else if (!open && m.kickoffAt && Date.parse(m.kickoffAt) <= now.getTime()) status = <span className="tag"><Lock size={14} aria-hidden="true" />Ya empezó</span>;
  else if (!open) status = <span className="tag"><Lock size={14} aria-hidden="true" />Cerrado</span>;

  const teamLine = (side: "home" | "away") => {
    const t = m[side];
    return (
      <div className="team-line">
        <TeamBadge team={t} size={32} />
        <span className="team-name" style={tbd ? { color: "var(--color-text-secondary)" } : undefined}>{t?.name ?? "A definir"}</span>
      </div>
    );
  };

  return (
    <article className={`card match${dirty || (open && (value.home == null) !== (value.away == null)) ? " is-dirty" : ""}`} aria-labelledby={titleId}>
      <div className="match-meta">
        <span className="when num">{when}</span>
        {status}
      </div>
      <h4 id={titleId} className="sr-only">{m.home?.name ?? "A definir"} contra {m.away?.name ?? "A definir"}</h4>
      <div className="match-teams">
        {teamLine("home")}
        {teamLine("away")}
      </div>
      {open ? (
        <div className="match-teams" role="group" aria-label={`Tu pronóstico para ${m.home!.name} contra ${m.away!.name}`}>
          <Stepper team={m.home!.name} value={value.home} onChange={(v) => onChange("home", v)} />
          <Stepper team={m.away!.name} value={value.away} onChange={(v) => onChange("away", v)} />
        </div>
      ) : (
        <div className={`score-board${m.status === "live" ? " is-live" : ""}`} aria-label={m.result ? `Resultado ${m.result.home} a ${m.result.away}` : "Sin resultado"} role="img">
          <span className={`score-cell${m.result ? "" : " is-empty"}`}>{m.result?.home ?? "–"}</span>
          <span className={`score-cell${m.result ? "" : " is-empty"}`}>{m.result?.away ?? "–"}</span>
        </div>
      )}
      {tbd && m.placeholder && <p className="match-foot">{m.placeholder}</p>}
      {noTime && <p className="match-foot t-secondary"><span className="row gap-1"><Clock3 size={14} aria-hidden="true" />Vas a poder pronosticar cuando se confirme el horario.</span></p>}
      {open && (value.home == null) !== (value.away == null) && (
        <p className="match-foot"><span className="row gap-1" style={{ color: "var(--color-warning-text)" }}><CircleDashed size={14} aria-hidden="true" />Falta el gol de {value.home == null ? m.home!.name : m.away!.name}</span></p>
      )}
      {open && (dirty || saved) && (
        <p className="match-foot">
          {dirty ? <span className="row gap-1" style={{ color: "var(--color-accent-text)" }}><CircleDashed size={14} aria-hidden="true" />Sin guardar</span>
            : <span className="row gap-1" style={{ color: "var(--color-success-text)" }}><CheckCircle2 size={14} aria-hidden="true" />Guardado</span>}
        </p>
      )}
      {closed && (
        <div className="match-foot">
          <span className="num">
            {saved ? <>Tu pronóstico <strong>{saved.home}–{saved.away}</strong></> : "No pronosticaste"}
            {m.manualOverride && m.status === "finished" ? " · cargado a mano" : ""}
          </span>
          <span className="row gap-2">
            {outcome === "exact" && <span className="tag tag-success"><Target size={14} aria-hidden="true" />Exacto</span>}
            {outcome === "outcome" && <span className="tag tag-accent"><CheckCircle2 size={14} aria-hidden="true" />Ganador</span>}
            {outcome === "miss" && <span className="tag"><Minus size={14} aria-hidden="true" />Sin acierto</span>}
            <Link className="link-btn" href={`/partidos/${m.id}`}>Pronósticos<span className="sr-only"> de {m.home!.name} contra {m.away!.name}</span><ChevronRight size={16} aria-hidden="true" /></Link>
          </span>
        </div>
      )}
    </article>
  );
}

function Stepper({ team, value, onChange }: { team: string; value: number | null; onChange: (v: number) => void }) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`Restar un gol a ${team}`} onClick={() => onChange((value ?? 1) - 1)} disabled={value === 0}>
        <Minus size={20} strokeWidth={2.25} aria-hidden="true" />
      </button>
      <output className={value == null ? "is-empty" : ""} aria-label={`Goles de ${team}`}>{value ?? "–"}</output>
      <button type="button" aria-label={`Sumar un gol a ${team}`} onClick={() => onChange((value ?? -1) + 1)} disabled={value === 30}>
        <Plus size={20} strokeWidth={2.25} aria-hidden="true" />
      </button>
    </div>
  );
}
