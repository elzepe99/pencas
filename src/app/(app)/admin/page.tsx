import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { AlertTriangle, ChevronRight, Plus, UsersRound } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getRepo } from "@/lib/data";
import { formatRelative, plural } from "@/lib/format";
import { statusLabel } from "@/lib/tournaments";
import { isOnDemand } from "@/lib/sync/client";
import { SyncButton } from "./SyncButton";

export const metadata: Metadata = { title: "Admin" };

// Traer un torneo entero puede tardar más que el límite por defecto del hosting.
export const maxDuration = 60;

export default async function Admin({ searchParams }: { searchParams: Promise<{ borrado?: string }> }) {
  await requireAdmin();
  const o = await (await getRepo()).adminOverview();
  const active = o.tournaments.filter((t) => t.status !== "finished").length;
  const pending = o.tournaments.reduce((a, t) => a + t.pendingResults, 0);
  const overrides = o.tournaments.reduce((a, t) => a + t.overrides, 0);
  const failing = o.tournaments.filter((t) => t.failingStreak >= 3);
  const onDemand = isOnDemand(o.apiMode);
  const sourceName = o.apiMode === "espn" ? "ESPN" : "Highlightly";
  const nearLimit = o.apiMode === "live" && o.apiUsageToday >= o.apiDailyLimit;

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="t-display">Administración</h1>
          <p className="t-body-sm t-secondary">Torneos, partidos, resultados y usuarios.</p>
        </div>
      </header>

      {(await searchParams).borrado && <p className="notice notice-accent" role="status" style={{ marginBlockEnd: "var(--space-3)" }}>Torneo borrado.</p>}
      {failing.map((t) => (
        <p key={t.id} className="notice notice-danger" role="alert" style={{ marginBlockEnd: "var(--space-3)" }}>
          <AlertTriangle size={18} aria-hidden="true" />
          <span>La sync de <strong>{t.name}</strong> falló {t.failingStreak} veces seguidas. Último error: {t.lastRun?.error ?? "sin detalle"}. Probá más tarde o cargá los resultados a mano.</span>
        </p>
      ))}
      {nearLimit && (
        <p className="notice notice-warning" role="alert" style={{ marginBlockEnd: "var(--space-3)" }}>
          <AlertTriangle size={18} aria-hidden="true" />Se llegó al tope diario de API-Football ({o.apiDailyLimit}). Hasta mañana, los resultados se cargan a mano.
        </p>
      )}

      <dl className="stat-grid">
        <div className="stat"><dt className="t-caption t-secondary">Torneos activos</dt><dd className="big" style={{ margin: 0 }}>{active}</dd></div>
        <div className="stat" style={pending ? { background: "var(--color-warning-subtle)" } : undefined}>
          <dt className="t-caption t-secondary" style={pending ? { color: "var(--color-warning-text)" } : undefined}>Sin resultado</dt>
          <dd className="big" style={{ margin: 0 }}>{pending}</dd>
        </div>
        <div className="stat"><dt className="t-caption t-secondary">Cargados a mano</dt><dd className="big" style={{ margin: 0 }}>{overrides}</dd></div>
        {o.apiMode !== "espn" && <div className="stat">
          <dt className="t-caption t-secondary">{onDemand ? "Consultas hoy" : "API hoy"} {o.apiMode === "mock" ? "(mock)" : ""}</dt>
          <dd className="big" style={{ margin: 0 }}><span className="num">{o.apiUsageToday}</span><span className="t-body-sm t-secondary">/{o.apiDailyLimit}</span></dd>
        </div>}
      </dl>

      <section className="section" aria-labelledby="h-torneos">
        <div className="section-head t-label">
          <h2 id="h-torneos">Torneos</h2>
          <Link href="/admin/torneos/nuevo" className="link-btn section-action"><Plus size={16} aria-hidden="true" />Nuevo torneo</Link>
        </div>
        <div className="list-gap">
          {o.tournaments.map((t) => (
            <Link key={t.id} href={`/admin/torneos/${t.id}`} className="card group-card" style={{ "--accent-color": t.accent } as CSSProperties}>
              <span className="stack gap-1" style={{ minWidth: 0 }}>
                <span className="row gap-2" style={{ flexWrap: "wrap" }}>
                  <span className="t-heading">{t.name} {t.season}</span>
                  <span className={`tag ${t.status === "live" ? "tag-success" : t.status === "upcoming" ? "tag-accent" : ""}`}>{statusLabel[t.status]}</span>
                </span>
                <span className="t-caption t-secondary">
                  {t.source === "api" ? onDemand ? sourceName : `API-Football · liga ${t.apiLeagueId} · ${t.apiSeason}` : "Carga manual"} · {plural(t.matchCount, { one: "# partido", other: "# partidos" })}
                  {t.source === "api" ? ` · ${onDemand ? "actualizado" : "fixture"} ${formatRelative(t.lastFixtureSyncAt)}` : ""}
                </span>
                {t.pendingResults > 0 && <span><span className="tag tag-warning">{plural(t.pendingResults, { one: "1 partido sin resultado", other: "# partidos sin resultado" })}</span></span>}
              </span>
              <ChevronRight size={20} aria-hidden="true" className="t-secondary" />
            </Link>
          ))}
        </div>
        <div style={{ marginBlockStart: "var(--space-3)" }}>
          {onDemand
            ? <SyncButton label="Actualizar todos los torneos" hint={`Trae de ${sourceName} partidos, horarios y resultados, y recalcula las tablas. ${o.apiMode === "highlightly" ? "Si no responde o se acaban las consultas del día, los resultados que falten salen de ESPN. " : ""}Conviene hacerlo antes de cada fecha (por cambios de horario) y al terminar los partidos.`} />
            : <SyncButton label="Sincronizar ahora" hint="Corre lo que toque según el plan: vivo cada 5 min y fixture cada 2 h." />}
        </div>
      </section>

      {o.recentRuns.length > 0 && (
        <section className="section" aria-labelledby="h-runs">
          <h2 id="h-runs" className="section-head t-label">Últimas sincronizaciones</h2>
          <ul className="card">
            {o.recentRuns.map((r, i) => (
              <li key={i} className="row-between t-body-sm" style={{ padding: "var(--space-3) var(--space-4)", borderBlockStart: i ? "1px solid var(--color-separator)" : undefined }}>
                <span className="grow stack" style={{ minWidth: 0 }}>
                  <span className="truncate">{r.kind === "live" ? "En vivo (todos los torneos)" : r.tournamentName ?? "Plan"} · {formatRelative(r.startedAt)}</span>
                  {r.error && <span className="t-caption t-secondary">{r.error}</span>}
                </span>
                <span className={`tag ${r.status === "ok" ? "tag-success" : r.status === "error" ? "tag-danger" : ""}`}>{r.status === "ok" ? plural(r.changes, { one: "1 cambio", other: "# cambios" }) : r.status === "error" ? "Error" : "Salteada"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section" aria-labelledby="h-usuarios">
        <h2 id="h-usuarios" className="section-head t-label">Usuarios</h2>
        <Link href="/admin/usuarios" className="card group-card">
          <span className="row gap-3">
            <UsersRound size={22} aria-hidden="true" />
            <span className="stack">
              <span className="t-heading">Usuarios y roles</span>
              <span className="t-caption t-secondary">{plural(o.usersCount, { one: "# usuario", other: "# usuarios" })} · {plural(o.adminsCount, { one: "# admin global", other: "# admins globales" })}</span>
            </span>
          </span>
          <ChevronRight size={20} aria-hidden="true" className="t-secondary" />
        </Link>
      </section>
    </>
  );
}
