"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LinkPending } from "./LinkPending";
import { CalendarDays, House, ShieldCheck, UserRound, UsersRound } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Inicio", icon: House, match: (p: string) => p === "/" },
  { href: "/partidos", label: "Partidos", icon: CalendarDays, match: (p: string) => p.startsWith("/partidos") || p.startsWith("/especiales") },
  { href: "/grupos", label: "Grupos", icon: UsersRound, match: (p: string) => p.startsWith("/grupos") },
  { href: "/admin", label: "Admin", icon: ShieldCheck, match: (p: string) => p.startsWith("/admin"), admin: true },
  { href: "/perfil", label: "Perfil", icon: UserRound, match: (p: string) => p.startsWith("/perfil") },
];

export function Nav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const t = useSearchParams().get("t");
  return (
    <nav className="nav" aria-label="Principal">
      <div className="nav-brand" aria-hidden="true">
        <span className="brand-mark">P</span>
        <span className="brand-word">Penca</span>
      </div>
      {ITEMS.filter((i) => !i.admin || isAdmin).map((i) => {
        const active = i.match(path);
        const Icon = i.icon;
        const href = t && (i.href === "/" || i.href === "/partidos") ? `${i.href}?t=${t}` : i.href;
        return (
          <Link key={i.href} href={href} aria-current={active ? "page" : undefined}>
            <Icon size={22} strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
            <span>{i.label}</span>
            <LinkPending />
          </Link>
        );
      })}
    </nav>
  );
}
