import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { GroupSummary } from "@/lib/data/types";
import { plural } from "@/lib/format";

export function Delta({ rank, prev }: { rank: number | null; prev: number | null }) {
  const d = rank != null && prev != null ? prev - rank : 0;
  if (d > 0) return <span className="delta up"><ArrowUp size={14} aria-hidden="true" />{d}<span className="sr-only">{plural(d, { one: " puesto arriba", other: " puestos arriba" })}</span></span>;
  if (d < 0) return <span className="delta down"><ArrowDown size={14} aria-hidden="true" />{-d}<span className="sr-only">{plural(-d, { one: " puesto abajo", other: " puestos abajo" })}</span></span>;
  return <span className="delta same"><Minus size={14} aria-hidden="true" /><span className="sr-only">sin cambios</span></span>;
}

export function GroupCard({ g, accent, tournamentLabel }: { g: GroupSummary; accent: string; tournamentLabel?: string }) {
  return (
    <Link href={`/grupos/${g.id}`} className="card group-card" style={{ "--accent-color": accent } as CSSProperties}>
      <span className="stack gap-1" style={{ minWidth: 0 }}>
        <span className="row gap-2" style={{ minWidth: 0 }}>
          <span className="t-heading truncate">{g.name}</span>
          {g.role === "admin" && <span className="tag tag-ink">Admin</span>}
        </span>
        <span className="t-caption t-secondary">
          {tournamentLabel ? `${tournamentLabel} · ` : ""}{plural(g.members, { one: "# integrante", other: "# integrantes" })}
          {g.leaderName && g.myRank !== 1 ? ` · lidera ${g.leaderName}` : ""}
        </span>
      </span>
      <span className="group-rank">
        <span className={`big${g.myRank === 1 ? " is-first" : ""}`}><span className="sr-only">Puesto </span>#{g.myRank ?? "–"}</span>
        <span className="row gap-2 t-caption t-secondary" style={{ justifyContent: "flex-end" }}>
          <span className="num">{g.myPoints} pts</span>
          <Delta rank={g.myRank} prev={g.prevRank} />
        </span>
      </span>
    </Link>
  );
}
