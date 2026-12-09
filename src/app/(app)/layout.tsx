import { Suspense } from "react";
import { Nav } from "@/components/Nav";
import { requireMe } from "@/lib/auth";
import { isDemoMode } from "@/lib/env";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  return (
    <div className="shell">
      <a href="#contenido" className="skip-link">Saltar al contenido</a>
      <Suspense fallback={<nav className="nav" aria-label="Principal" />}>
        <Nav isAdmin={me.role === "admin"} />
      </Suspense>
      <main id="contenido" className="main" tabIndex={-1}>
        {isDemoMode() && (
          <p className="notice notice-accent t-caption" style={{ marginBlockEnd: "var(--space-4)" }}>
            <span>Modo demo: datos de ejemplo en memoria. Estás como <strong>{me.name}</strong>.</span>
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
