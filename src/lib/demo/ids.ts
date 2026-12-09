import { createHash } from "node:crypto";

/** UUID determinístico para los datos de ejemplo (mismo valor en seed.sql y en el modo demo). */
export function demoUuid(kind: string, key: string): string {
  const h = createHash("md5").update(`penca:${kind}:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
