import Link from "next/link";
import type { CSSProperties } from "react";
import type { Tournament } from "@/lib/data/types";
import { shortName } from "@/lib/tournaments";

export function TournamentSwitcher({ tournaments, current, basePath }: { tournaments: Tournament[]; current: string; basePath: string }) {
  return (
    <nav className="switcher" aria-label="Torneo">
      {tournaments.map((t) => (
        <Link key={t.id} href={`${basePath}?t=${t.id}`} className="switch-item" aria-current={t.id === current ? "page" : undefined} style={{ "--accent-color": t.accent } as CSSProperties}>
          <span className="dot" aria-hidden="true" />
          {shortName(t)}
        </Link>
      ))}
    </nav>
  );
}
