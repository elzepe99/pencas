"use client";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** Barra horizontal de links que deja a la vista el activo (el Uruguayo tiene 40 fases). */
export function ScrollNav({ active, label, className, style, children }: { active?: string; label: string; className: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !item) return;
    // Solo mueve la barra: scrollIntoView también movería la página.
    const a = nav.getBoundingClientRect(), b = item.getBoundingClientRect();
    nav.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
  }, [active]);
  return <nav ref={ref} className={className} aria-label={label} style={style}>{children}</nav>;
}
