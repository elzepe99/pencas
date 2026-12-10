import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getRepo } from "@/lib/data";
import { areSpecialsOpen, isPreliminaryPhase, specialsCloseLabel, timeLeftLabel } from "@/lib/domain/lock";
import { SpecialsForm } from "./SpecialsForm";

export const metadata: Metadata = { title: "Campeón y goleador" };

export default async function Especiales({ params }: { params: Promise<{ tid: string }> }) {
  const { tid } = await params;
  const repo = await getRepo();
  const [bundle, special, result] = await Promise.all([repo.getTournamentBundle(tid), repo.getMySpecial(tid), repo.getTournamentResult(tid)]);
  if (!bundle) notFound();
  const t = bundle.tournament;
  const now = new Date();
  const open = areSpecialsOpen(t.startsAt, now);
  // Con la fase de grupos publicada se elige entre sus equipos; antes, entre los que haya.
  const previa = new Set(bundle.phases.filter((p) => isPreliminaryPhase(p.name)).map((p) => p.id));
  const main = new Set(bundle.matches.filter((m) => !previa.has(m.phaseId)).flatMap((m) => [m.home?.id, m.away?.id]));
  const onlyPrevia = previa.size > 0 && !bundle.teams.some((x) => main.has(x.id));
  const teams = onlyPrevia ? bundle.teams : bundle.teams.filter((x) => main.has(x.id) || x.id === special?.championTeamId);
  return (
    <>
      <Link href={`/?t=${t.id}`} className="back-link"><ChevronLeft size={18} aria-hidden="true" />Inicio</Link>
      <header className="page-head" style={{ marginBlockStart: "var(--space-2)" }}>
        <div>
          <p className="t-label t-secondary">{t.name} {t.season}</p>
          <h1 className="t-display">Campeón y goleador</h1>
          <p className="t-body-sm t-secondary">
            {open ? `Cierra ${specialsCloseLabel(bundle.phases)}${t.startsAt ? ` (en ${timeLeftLabel(t.startsAt, now)})` : ""}.${onlyPrevia ? " Por ahora están los equipos de la fase previa: los demás aparecen cuando se publiquen los grupos." : ""} Se suman al final, con el puntaje de cada grupo.` : "Cerró al empezar el torneo. Se suma al final, con el puntaje de cada grupo."}
          </p>
        </div>
      </header>
      <SpecialsForm
        tournamentId={t.id} open={open} teams={teams} suggestions={t.scorerSuggestions}
        hasChampion={t.hasChampion} hasScorer={t.hasScorer}
        champion={special?.championTeamId ?? null} scorer={special?.scorerName ?? null}
        result={result}
      />
    </>
  );
}
