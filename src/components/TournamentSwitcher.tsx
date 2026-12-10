import Link from "next/link";
import { LinkPending } from "./LinkPending";
import { ScrollNav } from "./ScrollNav";
import type { CSSProperties } from "react";
import type { Tournament } from "@/lib/data/types";
import { labelIn } from "@/lib/tournaments";

export function TournamentSwitcher({ tournaments, current, basePath }: { tournaments: Tournament[]; current: string; basePath: string }) {
  // Los terminados, al final
  const sorted = [...tournaments].sort((a, b) => Number(a.status === "finished") - Number(b.status === "finished"));
  return (
    <ScrollNav className="switcher" label="Torneo" active={current}>
      {sorted.map((t) => (
        <Link key={t.id} prefetch={false} href={`${basePath}?t=${t.id}`} className="switch-item" aria-current={t.id === current ? "page" : undefined} style={{ "--accent-color": t.accent } as CSSProperties}>
          <span className="dot" aria-hidden="true" />
          {labelIn(t, tournaments)}
          <LinkPending />
        </Link>
      ))}
    </ScrollNav>
  );
}
