import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getRepo } from "@/lib/data";
import { isDemoMode, supabasePublicEnv } from "@/lib/env";
import { USERS } from "@/lib/demo/dataset";
import { demoUuid } from "@/lib/demo/ids";
import { demoLoginAction } from "@/app/actions";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const demo = isDemoMode();
  const env = supabasePublicEnv();
  const misconfigured = !demo && (!env.url || !env.anonKey);
  if (!demo && !misconfigured && (await (await getRepo()).getMe())) redirect("/");
  return (
    <main className="login">
      <div className="login-card">
        <div className="board" style={{ ["--accent-color" as string]: "var(--color-accent-solid)" }}>
          <p className="t-label">Libertadores · Sudamericana · Uruguayo</p>
          <h1 className="t-display" style={{ fontSize: "3rem", lineHeight: 1, marginBlockStart: "var(--space-2)" }}>PENCA</h1>
          <p className="t-body-sm" style={{ marginBlockStart: "var(--space-2)", color: "var(--color-text-scoreboard-dim)" }}>
            Pronosticá los partidos con tus grupos y mirá quién la tiene más clara.
          </p>
        </div>
        {sp.error === "oauth" && (
          <p className="notice notice-danger" role="alert">No pudimos entrar con Google. Probá de nuevo o usá usuario y contraseña.</p>
        )}
        {misconfigured ? (
          <p className="notice notice-danger" role="alert">
            <span>La app no está configurada: faltan las variables de Supabase (<code>NEXT_PUBLIC_SUPABASE_URL</code> y <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>). Cargalas en el hosting y volvé a publicar.</span>
          </p>
        ) : demo ? (
          <form action={demoLoginAction} className="card card-pad stack gap-3">
            <h2 className="t-heading">Modo demo</h2>
            <p className="t-body-sm t-secondary">No hay Supabase configurado: los datos viven en memoria y se reinician con el servidor. Elegí con quién entrar.</p>
            <label className="field">
              <span className="field-label">Usuario</span>
              <select name="userId" className="select" defaultValue={demoUuid("user", "leo")}>
                {USERS.map((u) => (
                  <option key={u.key} value={demoUuid("user", u.key)}>{u.name}{u.role === "admin" ? " (admin global)" : ""}</option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn btn-primary btn-lg">Entrar al demo</button>
          </form>
        ) : (
          <LoginForm />
        )}
        <p className="t-caption t-secondary" style={{ textAlign: "center" }}>¿Te pasaron un link de invitación? Entrá y te sumamos al grupo.</p>
      </div>
    </main>
  );
}
