import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { ChevronLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getRepo } from "@/lib/data";
import { formatRelative, plural } from "@/lib/format";
import { statusLabel } from "@/lib/tournaments";
import { SyncButton } from "../../SyncButton";
import { AddMatch, AutoSyncSwitch, MatchAdminRow, ResultForm } from "./AdminControls";

export const metadata: Metadata = { title: "Admin del torneo" };

export default async function AdminTorneo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fase?: string; creado?: string }> }) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const repo = await getRepo();
  const [bundle, overview, teams, result] = await Promise.all([repo.getTournamentBundle(id), repo.adminOverview(), repo.listTeams(), repo.getTournamentResult(id)]);
  if (!bundle) notFound();
  const t = bundle.tournament;
  const row = overview.tournaments.find((x) => x.id === id);
  const phaseId = bundle.phases.find((p) => p.id === sp.fase)?.id ?? bundle.matches.find((m) => m.status === "live" || m.status === "scheduled")?.phaseId ?? bundle.phases[0]?.id;
  const list = bundle.matches.filter((m) => m.phaseId === phaseId);
  const phaseName = bundle.phases.find((p) => p.id === phaseId)?.name ?? "";
  const now = new Date().getTime();

  return (
    <>
      <Link href="/admin" className="back-link"><ChevronLeft size={18} aria-hidden="true" />Admin</Link>
      <header className="page-head" style={{ marginBlockStart: "var(--space-2)" }}>
        <div>
          <p className="t-label t-secondary">Admin del torneo · {statusLabel[t.status]}</p>
          <h1 className="t-display">{t.name} {t.season}</h1>
        </div>
      </header>
      {sp.creado && <p className="notice notice-accent" role="status" style={{ marginBlockEnd: "var(--space-4)" }}>Torneo creado. {t.source === "api" ? "Importamos el fixture desde la API." : "Agregá las fases y los partidos a mano."}</p>}

      <section className="card card-pad stack gap-3" aria-labelledby="h-fuente">
        <h2 id="h-fuente" className="t-label t-secondary">Fuente de datos</h2>
        {t.source === "api" ? (
          <>
            <div className="row-between" style={{ flexWrap: "wrap" }}>
              <div>
                <p className="t-heading">API-Football{overview.apiMode === "mock" ? " (modo mock)" : ""}</p>
                <p className="t-caption t-secondary">Liga {t.apiLeagueId} · temporada {t.apiSeason} · fixture {formatRelative(t.lastFixtureSyncAt)}</p>
                {row?.lastRun && <p className="t-caption" style={{ color: row.lastRun.status === "error" ? "var(--color-danger-text)" : "var(--color-success-text)" }}>Última sync {formatRelative(row.lastRun.startedAt)}: {row.lastRun.status === "error" ? `error (${row.lastRun.error})` : plural(row.lastRun.changes, { one: "1 cambio", other: "# cambios" })}</p>}
              </div>
              <SyncButton tournamentId={t.id} label="Sincronizar" />
            </div>
            <AutoSyncSwitch tournamentId={t.id} value={t.autoSync} />
          </>
        ) : (
          <p className="t-body-sm">Carga manual: los partidos y resultados los cargás vos desde acá.</p>
        )}
      </section>

      <section className="section" aria-labelledby="h-partidos">
        <h2 id="h-partidos" className="section-head t-label">Partidos</h2>
        <nav className="tabs" aria-label="Fase" style={{ marginBlockEnd: "var(--space-4)", "--accent-color": t.accent } as CSSProperties}>
          {bundle.phases.map((p) => (
            <Link key={p.id} href={`/admin/torneos/${t.id}?fase=${p.id}`} className="tab" aria-current={p.id === phaseId ? "page" : undefined}>{p.name}</Link>
          ))}
        </nav>
        {list.length === 0 ? <p className="empty t-body-sm t-secondary">Sin partidos en esta fase. Se crean solos con la sync, o agregalos a mano.</p> : (
          <ul className="list-gap">{list.map((m) => <MatchAdminRow key={m.id} m={m} phaseName={phaseName} late={!!m.kickoffAt && Date.parse(m.kickoffAt) + 150 * 60000 < now && !["finished", "cancelled", "postponed"].includes(m.status)} />)}</ul>
        )}
        <div style={{ marginBlockStart: "var(--space-4)" }}>
          <AddMatch tournamentId={t.id} phases={bundle.phases.map((p) => p.name)} defaultPhase={phaseName} teams={teams} />
        </div>
      </section>

      {(t.hasChampion || t.hasScorer) && (
        <section className="section" aria-labelledby="h-final">
          <h2 id="h-final" className="section-head t-label">Campeón y goleador del torneo</h2>
          <ResultForm tournamentId={t.id} teams={bundle.teams} result={result} hasChampion={t.hasChampion} hasScorer={t.hasScorer} />
        </section>
      )}
    </>
  );
}
