import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, LogOut, MessageCircle, PartyPopper, Settings, Trophy } from "lucide-react";
import { getRepo } from "@/lib/data";
import { siteUrl } from "@/lib/env";
import { plural } from "@/lib/format";
import { Avatar } from "@/components/Avatar";
import { CopyButton } from "@/components/CopyButton";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Delta } from "@/components/GroupCard";
import { leaveGroupAction } from "@/app/actions";

export const metadata: Metadata = { title: "Grupo" };

export default async function GroupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string; bienvenida?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const repo = await getRepo();
  const g = await repo.getGroup(id);
  if (!g) notFound();
  const t = (await repo.listTournaments()).find((x) => x.id === g.tournamentId)!;
  const link = `${siteUrl()}/i/${g.code.toLowerCase()}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(`Sumate a mi penca "${g.name}" de la ${t.name}: ${link}`)}`;
  const isAdmin = g.role === "admin";
  const amMember = g.standings.some((r) => r.isMe);
  const scoring: [string, number][] = [["Exacto", g.scoring.exact], ["Ganador o empate", g.scoring.outcome], ...(t.hasChampion ? [["Campeón", g.scoring.champion] as [string, number]] : []), ...(t.hasScorer ? [["Goleador", g.scoring.scorer] as [string, number]] : [])];

  return (
    <>
      <Link href="/grupos" className="back-link"><ChevronLeft size={18} aria-hidden="true" />Grupos</Link>
      <header className="page-head" style={{ marginBlockStart: "var(--space-2)" }}>
        <div>
          <p className="t-label t-secondary">{t.name} {t.season} · {plural(g.members, { one: "# integrante", other: "# integrantes" })}</p>
          <h1 className="t-display">{g.name}</h1>
        </div>
        {isAdmin && <Link href={`/grupos/${g.id}/ajustes`} className="icon-btn" aria-label="Ajustes del grupo"><Settings size={20} aria-hidden="true" /></Link>}
      </header>

      {(sp.nuevo || sp.bienvenida) && (
        <p className="notice notice-accent" role="status" style={{ marginBlockEnd: "var(--space-4)" }}>
          <PartyPopper size={18} aria-hidden="true" />
          {sp.nuevo ? "Grupo creado. Pasales el link a tus amigos para que se sumen." : "Ya sos parte del grupo. Tus pronósticos del torneo cuentan acá también."}
        </p>
      )}

      <section className="card card-pad stack gap-3" aria-labelledby="h-inv">
        <h2 id="h-inv" className="t-label t-secondary">Invitar</h2>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <span className="code-board" aria-label={`Código ${g.code.split("").join(" ")}`} role="img">
            {g.code.split("").map((c, i) => <span key={i} className={c === "-" ? "sep" : ""}>{c}</span>)}
          </span>
          <span className="t-caption t-secondary truncate grow" style={{ minWidth: "10rem" }}>{link.replace(/^https?:\/\//, "")}</span>
        </div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <CopyButton text={link} />
          <a className="btn btn-secondary" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden="true" />Mandar por WhatsApp</a>
        </div>
      </section>

      {g.prize && (
        <section className="notice notice-gold" style={{ marginBlockStart: "var(--space-3)" }} aria-label="Premio">
          <Trophy size={18} aria-hidden="true" />
          <span><strong className="t-label" style={{ display: "block", color: "var(--color-gold-text)" }}>Premio</strong>{g.prize}</span>
        </section>
      )}

      <section className="section" aria-labelledby="h-tabla">
        <h2 id="h-tabla" className="section-head t-label">Tabla</h2>
        <div className="card table-scroll" role="region" aria-labelledby="h-tabla" tabIndex={0}>
          <table className="standings">
            <caption className="sr-only">Posiciones de {g.name}. Desempate: exactos, después aciertos de ganador; si siguen iguales, comparten el puesto.</caption>
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Puesto</span>#</th>
                <th scope="col">Jugador</th>
                <th scope="col" className="n"><span aria-hidden="true">Exa</span><span className="sr-only">Exactos</span></th>
                <th scope="col" className="n">Pts</th>
              </tr>
            </thead>
            <tbody>
              {g.standings.map((r) => (
                <tr key={r.userId} className={r.isMe ? "is-me" : undefined}>
                  <td><span className={`pos num${r.rank === 1 ? " is-first" : ""}`}>{r.rank}</span></td>
                  <td>
                    <span className="row gap-2" style={{ minWidth: 0 }}>
                      <Avatar name={r.name} size={28} />
                      <span className="truncate" style={{ fontWeight: r.isMe ? 700 : 500 }}>{r.isMe ? `${r.name} (vos)` : r.name}</span>
                      <Delta rank={r.rank} prev={r.prevRank} />
                    </span>
                  </td>
                  <td className="n num t-secondary">{r.exactHits}</td>
                  <td className="n"><span className="pts num">{r.points}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="t-caption t-secondary" style={{ marginBlockStart: "var(--space-2)" }}>Desempate: más exactos, después más aciertos de ganador; si siguen iguales, comparten el puesto. Las flechas muestran cuánto cambió cada uno con los partidos del último día. Los pronósticos de los demás se ven cuando cada partido empieza.</p>
      </section>

      <section className="section" aria-labelledby="h-puntaje">
        <div className="section-head t-label">
          <h2 id="h-puntaje">Puntaje de este grupo</h2>
          {isAdmin && <Link className="link-btn section-action" href={`/grupos/${g.id}/ajustes`}>Editar<span className="sr-only"> el puntaje</span></Link>}
        </div>
        <dl className="stat-grid">
          {scoring.map(([l, v]) => (
            <div key={l} className="stat"><dt className="t-caption t-secondary">{l}</dt><dd className="big" style={{ margin: 0 }}>{v}</dd></div>
          ))}
        </dl>
      </section>

      {amMember && !(isAdmin && g.standings.filter((r) => r.role === "admin").length === 1) && (
        <div className="section">
          <ConfirmAction
            trigger={<><LogOut size={18} aria-hidden="true" />Salir del grupo</>}
            title={`¿Salir de "${g.name}"?`}
            body="Dejás de aparecer en la tabla. Tus pronósticos siguen valiendo en tus otros grupos. Para volver necesitás el código."
            confirmLabel="Salir del grupo"
            action={leaveGroupAction}
            hidden={{ groupId: g.id }}
          />
        </div>
      )}
    </>
  );
}
