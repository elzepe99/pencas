import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { CalendarClock } from "lucide-react";
import { requireMe } from "@/lib/auth";
import { getRepo } from "@/lib/data";
import { isPredictionOpen } from "@/lib/domain/lock";
import { pickTournament } from "@/lib/tournaments";
import { TournamentSwitcher } from "@/components/TournamentSwitcher";
import { LinkPending } from "@/components/LinkPending";
import { ScrollNav } from "@/components/ScrollNav";
import { UpdateStatus } from "@/components/UpdateStatus";
import { PredictionBoard } from "@/components/PredictionBoard";

export const metadata: Metadata = { title: "Partidos" };

export const maxDuration = 60; // el admin puede actualizar desde acá

export default async function Partidos({ searchParams }: { searchParams: Promise<{ t?: string; fase?: string }> }) {
  const me = await requireMe();
  const sp = await searchParams;
  const repo = await getRepo();
  const [tournaments, groups] = await Promise.all([repo.listTournaments(), repo.listMyGroups()]);
  const t = pickTournament(tournaments, groups, sp.t);
  if (!t) return <p className="empty">Todavía no hay torneos.</p>;
  const [bundle, saved] = await Promise.all([repo.getTournamentBundle(t.id), repo.getMyPredictions(t.id)]);
  const now = new Date();
  const phases = (bundle?.phases ?? []).filter((p) => bundle!.matches.some((m) => m.phaseId === p.id) || p.id === sp.fase);
  const active = bundle?.matches.find((m) => m.status === "live") ?? bundle?.matches.find((m) => isPredictionOpen({ kickoffAt: m.kickoffAt, status: m.status, homeTeamId: m.home?.id ?? null, awayTeamId: m.away?.id ?? null }, now));
  const phaseId = phases.find((p) => p.id === sp.fase)?.id ?? active?.phaseId ?? phases.at(-1)?.id;
  const list = (bundle?.matches ?? []).filter((m) => m.phaseId === phaseId);

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="t-display">Partidos</h1>
          <p className="t-body-sm t-secondary">Se pronostica el resultado a los 90&apos;. Cada partido cierra cuando empieza.</p>
        </div>
      </header>
      <TournamentSwitcher tournaments={tournaments} current={t.id} basePath="/partidos" />
      <UpdateStatus t={t} matches={bundle?.matches ?? []} now={now} isAdmin={me.role === "admin"} />
      <ScrollNav className="tabs" label="Fase" active={phaseId} style={{ marginBlock: "var(--space-4) var(--space-5)", "--accent-color": t.accent } as CSSProperties}>
        {phases.map((p) => (
          <Link key={p.id} prefetch={false} href={`/partidos?t=${t.id}&fase=${p.id}`} className="tab" aria-current={p.id === phaseId ? "page" : undefined}>
            {p.name}
            {p.id === active?.phaseId && <span className="sr-only"> (fase actual)</span>}
            <LinkPending />
          </Link>
        ))}
      </ScrollNav>
      {list.length === 0 ? (
        <div className="empty">
          <CalendarClock size={28} aria-hidden="true" />
          <p className="t-heading">Todavía sin partidos</p>
          <p className="t-body-sm t-secondary">Los vas a ver acá cuando se publiquen los partidos.</p>
        </div>
      ) : (
        <PredictionBoard userId={me.id} matches={list} saved={saved} now={now.toISOString()} />
      )}
    </>
  );
}
