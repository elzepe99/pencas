import Link from "next/link";

export default function NotFound() {
  return (
    <main className="login">
      <div className="login-card" style={{ textAlign: "center" }}>
        <p className="t-label t-secondary">Error 404</p>
        <h1 className="t-display">Esta página no existe</h1>
        <p className="t-secondary">Puede que el grupo o el partido se haya borrado, o que no seas parte del grupo.</p>
        <Link href="/" className="btn btn-primary">Volver al inicio</Link>
      </div>
    </main>
  );
}
