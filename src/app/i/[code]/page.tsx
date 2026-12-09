import type { Metadata } from "next";
import Link from "next/link";
import { UsersRound } from "lucide-react";
import { getRepo } from "@/lib/data";
import { parseInviteInput } from "@/lib/domain/invite";
import { acceptInviteAction, startInviteLoginAction } from "@/app/actions";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "Invitación" };

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = parseInviteInput(raw);
  const repo = await getRepo();
  const [preview, me] = await Promise.all([code ? repo.previewInvite(code) : null, repo.getMe()]);
  return (
    <main className="login">
      <div className="login-card">
        {!preview ? (
          <div className="empty">
            <UsersRound size={28} aria-hidden="true" />
            <h1 className="t-title">Esta invitación no existe</h1>
            <p className="t-body-sm t-secondary">Puede que el admin haya generado un código nuevo. Pedile el link actualizado.</p>
            <Link className="btn btn-secondary" href="/">Ir al inicio</Link>
          </div>
        ) : (
          <>
            <div className="board">
              <p className="t-label">Te invitaron a</p>
              <h1 className="t-display" style={{ marginBlockStart: "var(--space-1)" }}>{preview.groupName}</h1>
              <p className="t-body-sm" style={{ color: "var(--color-text-scoreboard-dim)", marginBlockStart: "var(--space-2)" }}>
                {preview.tournamentName} {preview.season} · {plural(preview.members, { one: "# integrante", other: "# integrantes" })}
              </p>
            </div>
            {me ? (
              <form action={acceptInviteAction}>
                <input type="hidden" name="code" value={code!} />
                <button type="submit" className="btn btn-primary btn-lg btn-block">Unirme al grupo</button>
              </form>
            ) : (
              <form action={startInviteLoginAction} className="stack gap-2">
                <input type="hidden" name="code" value={code!} />
                <button type="submit" className="btn btn-primary btn-lg btn-block">Entrar y unirme</button>
                <p className="t-caption t-secondary" style={{ textAlign: "center" }}>Después de entrar te sumamos al grupo.</p>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}
