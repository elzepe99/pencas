import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getRepo } from "@/lib/data";
import { areSpecialsOpen, timeLeftLabel } from "@/lib/domain/lock";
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
  return (
    <>
      <Link href={`/?t=${t.id}`} className="back-link"><ChevronLeft size={18} aria-hidden="true" />Inicio</Link>
      <header className="page-head" style={{ marginBlockStart: "var(--space-2)" }}>
        <div>
          <p className="t-label t-secondary">{t.name} {t.season}</p>
          <h1 className="t-display">Campeón y goleador</h1>
          <p className="t-body-sm t-secondary">
            {open ? `Elegí antes del primer partido${t.startsAt ? ` (cierra en ${timeLeftLabel(t.startsAt, now)})` : ""}. Se suman al final, con el puntaje de cada grupo.` : "Cerró al empezar el torneo. Se suma al final, con el puntaje de cada grupo."}
          </p>
        </div>
      </header>
      <SpecialsForm
        tournamentId={t.id} open={open} teams={bundle.teams} suggestions={t.scorerSuggestions}
        hasChampion={t.hasChampion} hasScorer={t.hasScorer}
        champion={special?.championTeamId ?? null} scorer={special?.scorerName ?? null}
        result={result}
      />
    </>
  );
}
