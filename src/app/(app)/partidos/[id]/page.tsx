import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, EyeOff } from "lucide-react";
import { getRepo } from "@/lib/data";
import { arePredictionsPublic, isAwaitingResult } from "@/lib/domain/lock";
import { outcomeOf } from "@/lib/domain/scoring";
import { formatDayHeading, formatTime } from "@/lib/format";
import { TeamBadge } from "@/components/TeamBadge";
import { Avatar } from "@/components/Avatar";

export const metadata: Metadata = { title: "Partido" };

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const repo = await getRepo();
  const data = await repo.getMatch(id);
  if (!data) notFound();
  const { match: m, tournament: t, phaseName } = data;
  const preds = await repo.getMatchPredictions(id);
  const isPublic = arePredictionsPublic({ kickoffAt: m.kickoffAt, status: m.status }, new Date());
  const awaiting = isAwaitingResult({ kickoffAt: m.kickoffAt, status: m.status, hasResult: !!m.result }, new Date());
  const label = (o: ReturnType<typeof outcomeOf>) => (o === "exact" ? <span className="tag tag-success">Exacto</span> : o === "outcome" ? <span className="tag tag-accent">Ganador</span> : o === "miss" ? <span className="tag">Sin acierto</span> : null);

  return (
    <>
      <Link href={`/partidos?t=${t.id}&fase=${m.phaseId}`} className="back-link"><ChevronLeft size={18} aria-hidden="true" />Partidos</Link>
      <header className="page-head" style={{ marginBlockStart: "var(--space-2)" }}>
        <div>
          <p className="t-label t-secondary">{t.name} · {phaseName}{m.leg ? ` · ${m.leg}` : ""}</p>
          <h1 className="t-title">{m.home?.name ?? "A definir"} vs {m.away?.name ?? "A definir"}</h1>
          <p className="t-body-sm t-secondary">{m.kickoffAt ? `${formatDayHeading(m.kickoffAt)} · ${formatTime(m.kickoffAt)} hs` : "Fecha y hora a confirmar"}</p>
        </div>
      </header>

      <section className="board" aria-label="Marcador">
        <div className="row" style={{ justifyContent: "space-between" }}>
          {[m.home, m.away].map((tm, i) => (
            <div key={i} className="stack gap-2" style={{ alignItems: "center", flex: 1, minWidth: 0 }}>
              <TeamBadge team={tm} size={48} />
              <span className="t-body-sm truncate" style={{ maxWidth: "100%" }}>{tm?.short ?? "?"}</span>
            </div>
          ))}
        </div>
        <div className={`score-board${m.status === "live" ? " is-live" : ""}`} style={{ gridAutoFlow: "column", justifyContent: "center", marginBlockStart: "var(--space-3)", background: "transparent" }} role="img" aria-label={m.result ? `Resultado ${m.result.home} a ${m.result.away}` : "Sin resultado todavía"}>
          <span className="score-cell" style={{ inlineSize: "4rem", blockSize: "4.5rem", fontSize: "3rem" }}>{m.result?.home ?? "–"}</span>
          <span className="score-cell" style={{ inlineSize: "4rem", blockSize: "4.5rem", fontSize: "3rem" }}>{m.result?.away ?? "–"}</span>
        </div>
        <p className="t-label" style={{ textAlign: "center", marginBlockStart: "var(--space-3)" }}>
          {awaiting ? "Falta el resultado" : m.status === "live" ? `En vivo${m.elapsed ? ` · ${m.elapsed}'` : ""}` : m.status === "finished" ? "Final · resultado a los 90'" : m.status === "postponed" ? "Postergado" : m.status === "cancelled" ? "Suspendido" : isPublic ? "Ya empezó" : "Por jugar"}
        </p>
      </section>

      <section className="section" aria-labelledby="h-preds">
        <h2 id="h-preds" className="section-head t-label">Pronósticos de tus grupos</h2>
        {!isPublic && (
          <p className="notice notice-accent" style={{ marginBlockEnd: "var(--space-3)" }}>
            <EyeOff size={18} aria-hidden="true" />Los pronósticos de los demás se ven cuando empieza el partido.
          </p>
        )}
        {preds.length === 0 ? (
          <p className="empty t-body-sm t-secondary">Nadie de tus grupos pronosticó este partido.</p>
        ) : (
          <ul className="card">
            {preds.map((p, i) => (
              <li key={p.userId} className="row" style={{ padding: "var(--space-3) var(--space-4)", borderBlockStart: i ? "1px solid var(--color-separator)" : undefined, background: p.isMe ? "var(--color-accent-subtle)" : undefined }}>
                <Avatar name={p.name} />
                <span className="grow truncate" style={{ fontWeight: p.isMe ? 700 : 500 }}>{p.isMe ? "Vos" : p.name}</span>
                {m.status === "finished" && label(outcomeOf(p, m.result))}
                <span className="pts num">{p.home}–{p.away}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
