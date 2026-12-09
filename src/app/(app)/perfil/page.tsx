import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { requireMe } from "@/lib/auth";
import { isDemoMode } from "@/lib/env";
import { USERS } from "@/lib/demo/dataset";
import { demoUuid } from "@/lib/demo/ids";
import { Avatar } from "@/components/Avatar";
import { demoLoginAction, logoutAction } from "@/app/actions";
import { NameForm, NotifySwitch, ThemeSwitch } from "./ProfileControls";
import { PushControls } from "./PushControls";

export const metadata: Metadata = { title: "Perfil" };

export default async function Perfil() {
  const me = await requireMe();
  const demo = isDemoMode();
  const account = me.provider === "google" ? `${me.email} · Google` : me.username ? `Usuario ${me.username}` : me.email ?? "";
  return (
    <>
      <header className="row gap-4" style={{ marginBlockEnd: "var(--space-6)" }}>
        <Avatar name={me.name} size={64} />
        <div className="stack gap-1" style={{ minWidth: 0 }}>
          <h1 className="t-display truncate">{me.name}</h1>
          <p className="t-body-sm t-secondary truncate">{account}</p>
          <span>{me.role === "admin" ? <span className="tag tag-ink">Admin global</span> : <span className="tag tag-accent">Jugador</span>}</span>
        </div>
      </header>

      <section aria-labelledby="h-nombre">
        <h2 id="h-nombre" className="section-head t-label">Nombre</h2>
        <NameForm name={me.name} />
      </section>

      <section className="section" aria-labelledby="h-apariencia">
        <h2 id="h-apariencia" className="section-head t-label">Apariencia</h2>
        <ThemeSwitch theme={me.theme} />
        <p className="field-hint" style={{ marginBlockStart: "var(--space-2)" }}>Claro por defecto. Se guarda en tu cuenta.</p>
      </section>

      <section className="section" aria-labelledby="h-avisos">
        <h2 id="h-avisos" className="section-head t-label">Notificaciones</h2>
        <PushControls publicKey={process.env.VAPID_PUBLIC_KEY?.trim() || null} />
        <h3 className="t-body-sm t-secondary" style={{ marginBlock: "var(--space-4) var(--space-2)" }}>Qué te avisamos</h3>
        <div className="card" style={{ paddingInline: "var(--space-4)" }}>
          <NotifySwitch k="notifyBeforeClose" label="Avisarme antes del cierre" hint="1 h antes, si no pronostiqué" value={me.notifyBeforeClose} />
          <NotifySwitch k="notifyResults" label="Resultados y tabla" hint="Cuando termina un partido" value={me.notifyResults} />
        </div>
        <p className="field-hint" style={{ marginBlockStart: "var(--space-2)" }}>Vale para todos los dispositivos donde activaste las notificaciones.</p>
      </section>

      {demo && (
        <section className="section" aria-labelledby="h-demo">
          <h2 id="h-demo" className="section-head t-label">Demo · ver la app como</h2>
          <form action={demoLoginAction} className="row" style={{ alignItems: "stretch" }}>
            <label className="sr-only" htmlFor="demo-user">Usuario</label>
            <select id="demo-user" name="userId" className="select grow" defaultValue={me.id}>
              {USERS.map((u) => <option key={u.key} value={demoUuid("user", u.key)}>{u.name}{u.role === "admin" ? " (admin global)" : ""}</option>)}
            </select>
            <button className="btn btn-secondary" type="submit">Cambiar</button>
          </form>
        </section>
      )}

      <form action={logoutAction} className="section">
        <button type="submit" className="btn btn-secondary btn-block"><LogOut size={18} aria-hidden="true" />Cerrar sesión</button>
      </form>
    </>
  );
}
