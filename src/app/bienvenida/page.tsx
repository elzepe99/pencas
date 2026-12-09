import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { OnboardingForm } from "./OnboardingForm";

export const metadata: Metadata = { title: "Bienvenida" };

export default async function Bienvenida() {
  const me = await requireMe({ allowOnboarding: true });
  if (me.onboarded) redirect("/");
  return (
    <main className="login">
      <div className="login-card">
        <div>
          <p className="t-label t-secondary">Primer ingreso</p>
          <h1 className="t-display">¿Cómo te mostramos?</h1>
          <p className="t-secondary" style={{ marginBlockStart: "var(--space-2)" }}>Es el nombre que van a ver tus amigos en las tablas. Lo podés cambiar después en Perfil.</p>
        </div>
        <OnboardingForm defaultName={me.name} />
      </div>
    </main>
  );
}
