import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getRepo } from "@/lib/data";
import { canChangeRole } from "@/lib/domain/permissions";
import { plural } from "@/lib/format";
import { Avatar } from "@/components/Avatar";
import { setRoleAction } from "@/app/actions";
import { ResetPassword, UserSearch } from "./UserControls";

export const metadata: Metadata = { title: "Usuarios y roles" };

export default async function Usuarios({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireAdmin();
  const q = ((await searchParams).q ?? "").trim().toLowerCase();
  const all = await (await getRepo()).listUsers();
  const users = q ? all.filter((u) => `${u.name} ${u.email ?? ""} ${u.username ?? ""}`.toLowerCase().includes(q)) : all;
  return (
    <>
      <Link href="/admin" className="back-link"><ChevronLeft size={18} aria-hidden="true" />Admin</Link>
      <header className="page-head" style={{ marginBlockStart: "var(--space-2)" }}>
        <div>
          <h1 className="t-display">Usuarios y roles</h1>
          <p className="t-body-sm t-secondary">{plural(all.length, { one: "# usuario", other: "# usuarios" })}. El admin de cada grupo no se asigna acá: es quien crea el grupo.</p>
        </div>
      </header>
      <UserSearch q={q} />
      {users.length === 0 ? <p className="empty t-body-sm t-secondary" style={{ marginBlockStart: "var(--space-4)" }}>No hay usuarios que coincidan con «{q}».</p> : (
        <ul className="card" style={{ marginBlockStart: "var(--space-4)" }}>
          {users.map((u, i) => (
            <li key={u.id} className="row" style={{ padding: "var(--space-3) var(--space-4)", borderBlockStart: i ? "1px solid var(--color-separator)" : undefined, flexWrap: "wrap" }}>
              <Avatar name={u.name} />
              <span className="grow stack" style={{ minWidth: "10rem" }}>
                <span className="row gap-2"><span style={{ fontWeight: 600 }} className="truncate">{u.name}</span>{u.role === "admin" && <span className="tag tag-ink">Admin</span>}</span>
                <span className="t-caption t-secondary truncate">
                  {u.username ? `usuario ${u.username}` : u.email} · {u.provider === "google" ? "Google" : "contraseña"}
                  {u.groupsAdmin ? ` · ${plural(u.groupsAdmin, { one: "admin de 1 grupo", other: "admin de # grupos" })}` : ""}
                </span>
              </span>
              <span className="row gap-2">
                {u.username && <ResetPassword userId={u.id} name={u.name} />}
                {canChangeRole({ id: me.id, role: me.role }, u.id) ? (
                  <form action={setRoleAction}>
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="role" value={u.role === "admin" ? "player" : "admin"} />
                    <button type="submit" className="btn btn-ghost">{u.role === "admin" ? "Quitar admin" : "Hacer admin"}<span className="sr-only"> a {u.name}</span></button>
                  </form>
                ) : <span className="t-caption t-secondary">Vos</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
