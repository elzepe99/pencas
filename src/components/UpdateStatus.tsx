import Link from "next/link";
import { RefreshCw } from "lucide-react";
import type { Match, Tournament } from "@/lib/data/types";
import { formatRelative, plural } from "@/lib/format";
import { updateNeeded } from "@/lib/tournaments";
import { SyncButton } from "@/app/(app)/admin/SyncButton";

/** Qué tan al día están los resultados. Al admin, además, le avisa cuándo conviene actualizar y le deja el botón a mano. */
export function UpdateStatus({ t, matches, now, isAdmin }: { t: Tournament; matches: Match[]; now: Date; isAdmin: boolean }) {
  if (t.source !== "api" || t.status === "finished" || !t.lastFixtureSyncAt) return null;
  const need = isAdmin ? updateNeeded(t, matches, now) : null;
  const updated = `Horarios y resultados actualizados ${formatRelative(t.lastFixtureSyncAt, now)}`;
  if (!need) return <p className="t-caption t-secondary row gap-1" style={{ marginBlockStart: "var(--space-3)" }}><RefreshCw size={14} aria-hidden="true" />{updated}</p>;
  return (
    <section className="card card-pad stack gap-3" style={{ marginBlockStart: "var(--space-4)" }} aria-label="Actualizar el torneo">
      <div>
        <p className="t-heading">{need.reason === "results" ? plural(need.count, { one: "Falta 1 resultado", other: "Faltan # resultados" }) : "Confirmá los horarios de la próxima fecha"}</p>
        <p className="t-caption t-secondary">{updated}. {need.reason === "results" ? <>Si después de actualizar sigue faltando, <Link href={`/admin/torneos/${t.id}`}>cargalo a mano</Link>.</> : "Los pronósticos cierran con el horario guardado."}</p>
      </div>
      <SyncButton tournamentId={t.id} label="Actualizar ahora" />
    </section>
  );
}
