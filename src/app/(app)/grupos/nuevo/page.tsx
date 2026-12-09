import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getRepo } from "@/lib/data";
import { DEFAULT_SCORING } from "@/lib/domain/types";
import { GroupForm } from "@/components/GroupForm";

export const metadata: Metadata = { title: "Crear grupo" };

export default async function NuevoGrupo({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const sp = await searchParams;
  const tournaments = (await (await getRepo()).listTournaments()).filter((t) => t.status !== "finished");
  const def = tournaments.find((t) => t.id === sp.t) ?? tournaments[0];
  return (
    <>
      <Link href="/grupos" className="back-link"><ChevronLeft size={18} aria-hidden="true" />Grupos</Link>
      <header className="page-head" style={{ marginBlockStart: "var(--space-2)" }}>
        <div>
          <h1 className="t-display">Crear grupo</h1>
          <p className="t-body-sm t-secondary">Vas a ser el admin: definís el puntaje, el premio y quién está.</p>
        </div>
      </header>
      {def ? (
        <GroupForm mode="create" tournaments={tournaments} defaults={{ tournamentId: def.id, name: "", prize: "", scoring: DEFAULT_SCORING }} />
      ) : (
        <p className="empty">No hay torneos abiertos para crear un grupo.</p>
      )}
    </>
  );
}
