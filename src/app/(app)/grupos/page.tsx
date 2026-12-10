import type { Metadata } from "next";
import Link from "next/link";
import { Plus, UsersRound } from "lucide-react";
import { getRepo } from "@/lib/data";
import { GroupCard } from "@/components/GroupCard";
import { labelIn, statusLabel } from "@/lib/tournaments";
import { JoinForm } from "./JoinForm";

export const metadata: Metadata = { title: "Grupos" };

export default async function Grupos({ searchParams }: { searchParams: Promise<{ borrado?: string }> }) {
  const sp = await searchParams;
  const repo = await getRepo();
  const [groups, tournaments] = await Promise.all([repo.listMyGroups(), repo.listTournaments()]);
  const byT = tournaments.map((t) => ({ t, list: groups.filter((g) => g.tournamentId === t.id) })).filter((x) => x.list.length);
  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="t-display">Grupos</h1>
          <p className="t-body-sm t-secondary">Cada grupo juega un torneo, con su propio puntaje. Tu pronóstico vale para todos.</p>
        </div>
      </header>
      {sp.borrado && <p className="notice" role="status" style={{ marginBlockEnd: "var(--space-4)" }}>Grupo borrado.</p>}
      <div className="stack gap-3">
        <Link href="/grupos/nuevo" className="btn btn-primary btn-lg btn-block"><Plus size={20} aria-hidden="true" />Crear grupo</Link>
        <JoinForm />
      </div>
      {byT.length === 0 ? (
        <div className="empty section">
          <UsersRound size={28} aria-hidden="true" />
          <p className="t-heading">Todavía no estás en ningún grupo</p>
          <p className="t-body-sm t-secondary">Creá uno y pasales el link a tus amigos, o unite con un código.</p>
        </div>
      ) : byT.map(({ t, list }) => (
        <section key={t.id} className="section" aria-labelledby={`h-${t.id}`}>
          <div className="section-head t-label">
            <h2 id={`h-${t.id}`}>{labelIn(t, tournaments)}</h2> <span className="tag section-action">{statusLabel[t.status]}</span>
          </div>
          <div className="list-gap">{list.map((g) => <GroupCard key={g.id} g={g} accent={t.accent} />)}</div>
        </section>
      ))}
    </>
  );
}
