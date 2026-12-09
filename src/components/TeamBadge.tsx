import type { Team } from "@/lib/data/types";
import type { CSSProperties } from "react";

/** Escudo: logo de la API si existe; si no, el genérico con colores del club y sigla. */
export function TeamBadge({ team, size = 32 }: { team: Team | null; size?: number }) {
  const style = { "--size": `${size}px`, "--c1": team?.c1, "--c2": team?.c2 } as CSSProperties;
  if (!team) return <span className="badge badge-tbd" style={style} aria-hidden="true">?</span>;
  return (
    <span className="badge" style={style} aria-hidden="true">
      {team.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={team.logoUrl} alt="" width={size} height={size} loading="lazy" />
      ) : (
        team.short
      )}
    </span>
  );
}
