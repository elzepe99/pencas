import type { CSSProperties } from "react";

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  return <span className="avatar" style={{ "--size": `${size}px` } as CSSProperties} aria-hidden="true">{initials}</span>;
}
