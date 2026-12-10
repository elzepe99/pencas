import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getRepo } from "@/lib/data";
import { isOnDemand } from "@/lib/sync/client";
import { NewTournamentForm } from "./NewTournamentForm";

export const metadata: Metadata = { title: "Nuevo torneo" };

export const maxDuration = 60;

export default async function NuevoTorneo() {
  await requireAdmin();
  const repo = await getRepo();
  // Highlightly y ESPN tienen una lista fija de competiciones: se muestra directo, sin buscador.
  const catalog = isOnDemand((await repo.adminOverview()).apiMode) ? await repo.searchLeagues("") : null;
  return (
    <>
      <Link href="/admin" className="back-link"><ChevronLeft size={18} aria-hidden="true" />Admin</Link>
      <header className="page-head" style={{ marginBlockStart: "var(--space-2)" }}>
        <div>
          <h1 className="t-display">Nuevo torneo</h1>
          <p className="t-body-sm t-secondary">Desde internet se importan fases, equipos y partidos. Si no, los cargás a mano.</p>
        </div>
      </header>
      <NewTournamentForm catalog={catalog} />
    </>
  );
}
