"use client";
import { useLinkStatus } from "next/link";

/** Va dentro de un <Link>: marca el link tocado mientras carga (el estilo está en a:has(.link-pending)). */
export function LinkPending() {
  return useLinkStatus().pending ? <span className="link-pending" aria-hidden="true" /> : null;
}
