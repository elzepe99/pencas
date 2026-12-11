import Link from "next/link";
import type { CSSProperties } from "react";
import { ChevronRight, Lock, Trophy, UsersRound } from "lucide-react";
import { getRepo } from "@/lib/data";
import { requireMe } from "@/lib/auth";
import { areSpecialsOpen, isAwaitingResult, isPredictionOpen, specialsCloseLabel, timeLeftLabel } from "@/lib/domain/lock";
import { labelIn, pickTournament } from "@/lib/tournaments";
import { plural } from "@/lib/format";
import { TournamentSwitcher } from "@/components/TournamentSwitcher";
import { UpdateStatus } from "@/components/UpdateStatus";
import { PredictionBoard } from "@/components/PredictionBoard";
import { GroupCard } from "@/components/GroupCard";

export const maxDuration = 60; // el admin puede actualizar desde acá

export default async function Home({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const me = await requireMe();
  const repo = await getRepo();
  const [tournaments, groups] = await Promise.all([repo.listTournaments(), repo.listMyGroups()]);
  const t = pickTournament(tournaments, groups, (await searchParams).t);
  if (!t) {
    return (
      <div className="empty">
        <Trophy size={28} aria-hidden="true" />
        <h1 className="t-title">Todavía no hay torneos</h1>
        <p className="t-body-sm t-secondary">{me.role === "admin" ? "Creá el primero desde Admin." : "Cuando el admin cargue un torneo, lo vas a ver acá."}</p>
        {me.role === "admin" && <Link href="/admin/torneos/nuevo" className="btn btn-primary">Crear torneo</Link>}
      </div>
    );
  }
  const [bundle, saved, special] = await Promise.all([repo.getTournamentBundle(t.id), repo.getMyPredictions(t.id), repo.getMySpecial(t.id)]);
  const now = new Date();
  const matches = bundle?.matches ?? [];
  const live = matches.filter((m) => m.status === "live" && !isAwaitingResult({ kickoffAt: m.kickoffAt, status: m.status, hasResult: !!m.result }, now));
  const open = matches.filter((m) => isPredictionOpen({ kickoffAt: m.kickoffAt, status: m.status, homeTeamId: m.home?.id ?? null, awayTeamId: m.away?.id ?? null }, now));
  const missing = open.filter((m) => !saved[m.id]);
  const nextUp = (missing.length ? missing : open).slice(0, 3);
  const myGroups = groups.filter((g) => g.tournamentId === t.id);
  const best = [...myGroups].filter((g) => g.myRank).sort((a, b) => a.myRank! - b.myRank!)[0];
  const currentPhase = bundle?.phases.find((p) => p.id === (live[0] ?? open[0] ?? matches.at(-1))?.phaseId);
  const specialsOpen = areSpecialsOpen(t.startsAt, now);
  const hasSpecials = t.hasChampion || t.hasScorer;
  const champion = special?.championTeamId ? bundle?.teams.find((x) => x.id === special.championTeamId) : null;

  return (
    <>
      <header className="page-head">
        <div>
          <p className="t-body-sm t-secondary">Hola, {me.name}</p>
          <h1 className="t-display">{t.name} <span className="t-secondary" style={{ fontWeight: 600 }}>{t.season}</span></h1>
        </div>
      </header>
      <TournamentSwitcher tournaments={tournaments} current={t.id} basePath="/" />
      <UpdateStatus t={t} matches={matches} now={now} isAdmin={me.role === "admin"} />

      <section className="board" style={{ marginBlockStart: "var(--space-4)", "--accent-color": t.accent } as CSSProperties} aria-label="Resumen">
        <p className="t-label">{t.status === "upcoming" ? "Empieza pronto" : t.status === "finished" ? "Torneo terminado" : "Fase actual"}</p>
        <p className="t-title" style={{ marginBlockStart: "var(--space-1)" }}>{currentPhase?.name ?? "Sin partidos cargados"}</p>
        <div className="board-grid">
          <Link className="board-cell" href={`/partidos?t=${t.id}`}>
            <span className="big">{missing.length}</span>
            <span className="sub">{missing.length === 0 ? "Tenés todo pronosticado" : plural(missing.length, { one: "partido sin pronosticar", other: "partidos sin pronosticar" })}</span>
          </Link>
          {best ? (
            <Link className="board-cell" href={`/grupos/${best.id}`}>
              <span className="big">#{best.myRank}</span>
              <span className="sub truncate">en {best.name}</span>
            </Link>
          ) : (
            <Link className="board-cell" href="/grupos">
              <span className="big">0</span>
              <span className="sub">grupos en este torneo</span>
            </Link>
          )}
          {live.length > 0 && (
            <a className="board-cell" href="#en-vivo">
              <span className="big" style={{ color: "var(--color-live-score)" }}>{live.length}</span>
              <span className="sub">{plural(live.length, { one: "partido en vivo", other: "partidos en vivo" })}</span>
            </a>
          )}
        </div>
      </section>

      {live.length > 0 && (
        <section className="section" id="en-vivo" aria-labelledby="h-vivo">
          <h2 id="h-vivo" className="section-head t-label">En vivo</h2>
          <PredictionBoard userId={me.id} matches={live} saved={saved} now={now.toISOString()} groupByDay={false} />
        </section>
      )}

      <section className="section" aria-labelledby="h-prox">
        <div className="section-head t-label">
          <h2 id="h-prox">{missing.length ? "Te faltan estos" : "Próximos partidos"}</h2>
          <Link className="link-btn section-action" href={`/partidos?t=${t.id}`}>Ver todos los partidos<ChevronRight size={16} aria-hidden="true" /></Link>
        </div>
        <PredictionBoard userId={me.id} matches={nextUp} saved={saved} now={now.toISOString()} groupByDay={false} showDay emptyText="No hay partidos abiertos para pronosticar." />
      </section>

      {hasSpecials && t.status !== "finished" && (
        <section className="section" aria-labelledby="h-esp">
          <h2 id="h-esp" className="section-head t-label">Campeón y goleador</h2>
          <Link href={`/especiales/${t.id}`} className="card card-pad row match-link" style={{ alignItems: "center" }}>
            <span className={`tag ${specialsOpen ? "tag-gold" : ""}`} aria-hidden="true" style={{ minHeight: "2.5rem", paddingInline: "0.6rem" }}>
              {specialsOpen ? <Trophy size={20} /> : <Lock size={20} />}
            </span>
            <span className="grow">
              <span className="t-heading" style={{ display: "block" }}>
                {special?.championTeamId || special?.scorerName ? `${champion?.name ?? "Sin campeón"} · ${special?.scorerName ?? "sin goleador"}` : specialsOpen ? "Todavía no elegiste" : "No elegiste a tiempo"}
              </span>
              <span className="t-caption t-secondary">
                {specialsOpen ? (t.startsAt ? `Cierra en ${timeLeftLabel(t.startsAt, now)}, ${specialsCloseLabel(bundle?.phases ?? [])}` : `Cierra ${specialsCloseLabel(bundle?.phases ?? [])}`) : "Cerró al empezar el torneo · se suma al final"}
              </span>
            </span>
            <ChevronRight size={20} aria-hidden="true" className="t-secondary" />
          </Link>
        </section>
      )}

      <section className="section" aria-labelledby="h-grupos">
        <div className="section-head t-label">
          <h2 id="h-grupos">Mis grupos en {labelIn(t, tournaments)}</h2>
          <Link className="link-btn section-action" href="/grupos">Todos los grupos<ChevronRight size={16} aria-hidden="true" /></Link>
        </div>
        {myGroups.length === 0 ? (
          <div className="empty">
            <UsersRound size={28} aria-hidden="true" />
            <p className="t-heading">Sin grupos en este torneo</p>
            <p className="t-body-sm t-secondary">Armá uno con tus amigos o unite con el código que te pasaron.</p>
            <Link href={`/grupos/nuevo?t=${t.id}`} className="btn btn-primary">Crear grupo</Link>
          </div>
        ) : (
          <div className="list-gap">{myGroups.map((g) => <GroupCard key={g.id} g={g} accent={t.accent} />)}</div>
        )}
      </section>
    </>
  );
}
