import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, RefreshCw, Trash2, UserMinus } from "lucide-react";
import { getRepo } from "@/lib/data";
import { Avatar } from "@/components/Avatar";
import { ConfirmAction } from "@/components/ConfirmAction";
import { GroupForm } from "@/components/GroupForm";
import { deleteGroupAction, regenerateCodeAction, removeMemberAction } from "@/app/actions";

export const metadata: Metadata = { title: "Ajustes del grupo" };

export default async function Ajustes({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const repo = await getRepo();
  const g = await repo.getGroup(id);
  if (!g) notFound();
  if (g.role !== "admin") redirect(`/grupos/${id}`);
  const tournaments = await repo.listTournaments();
  const members = [...g.standings].sort((a, b) => a.name.localeCompare(b.name, "es"));
  return (
    <>
      <Link href={`/grupos/${id}`} className="back-link"><ChevronLeft size={18} aria-hidden="true" />{g.name}</Link>
      <header className="page-head" style={{ marginBlockStart: "var(--space-2)" }}>
        <div><h1 className="t-display">Ajustes del grupo</h1></div>
      </header>
      <GroupForm mode="edit" tournaments={tournaments} defaults={{ groupId: g.id, tournamentId: g.tournamentId, name: g.name, prize: g.prize ?? "", scoring: g.scoring }} />

      <section className="section" aria-labelledby="h-miembros">
        <h2 id="h-miembros" className="section-head t-label">Integrantes</h2>
        <ul className="card">
          {members.map((m, i) => (
            <li key={m.userId} className="row" style={{ padding: "var(--space-2) var(--space-4)", minHeight: "3.5rem", borderBlockStart: i ? "1px solid var(--color-separator)" : undefined }}>
              <Avatar name={m.name} />
              <span className="grow truncate" style={{ fontWeight: 600 }}>{m.isMe ? `${m.name} (vos)` : m.name}</span>
              {m.role === "admin" ? <span className="tag tag-ink">Admin</span> : (
                <ConfirmAction
                  triggerClassName="btn btn-ghost"
                  trigger={<><UserMinus size={18} aria-hidden="true" />Quitar<span className="sr-only"> a {m.name}</span></>}
                  title={`¿Quitar a ${m.name}?`}
                  body={`Sale de la tabla de "${g.name}". Puede volver si alguien le pasa el código.`}
                  confirmLabel={`Quitar a ${m.name}`}
                  action={removeMemberAction}
                  hidden={{ groupId: g.id, userId: m.userId }}
                />
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="section stack gap-3" aria-labelledby="h-codigo">
        <h2 id="h-codigo" className="section-head t-label">Código de invitación</h2>
        <p className="t-body-sm t-secondary">Código actual: <strong className="num">{g.code}</strong>. Si lo regenerás, el link anterior deja de funcionar.</p>
        <ConfirmAction
          triggerClassName="btn btn-secondary"
          trigger={<><RefreshCw size={18} aria-hidden="true" />Regenerar código</>}
          title="¿Regenerar el código?"
          body="El link y el código actuales dejan de funcionar. Los que ya están en el grupo siguen igual."
          confirmLabel="Regenerar código"
          action={regenerateCodeAction}
          hidden={{ groupId: g.id }}
        />
      </section>

      <section className="section stack gap-3" aria-labelledby="h-borrar">
        <h2 id="h-borrar" className="section-head t-label">Borrar grupo</h2>
        <ConfirmAction
          trigger={<><Trash2 size={18} aria-hidden="true" />Borrar grupo</>}
          title={`¿Borrar "${g.name}"?`}
          body={`Se borra la tabla y salen los ${g.members} integrantes. No se puede deshacer. Los pronósticos de cada uno no se borran.`}
          confirmLabel="Borrar grupo"
          action={deleteGroupAction}
          hidden={{ groupId: g.id }}
        />
      </section>
    </>
  );
}
