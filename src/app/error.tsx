"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="login">
      <div className="login-card" style={{ textAlign: "center" }}>
        <h1 className="t-display">No pudimos cargar esta pantalla</h1>
        <p className="t-secondary">Revisá tu conexión y probá de nuevo. Si sigue pasando, avisale al admin.</p>
        <button type="button" className="btn btn-primary" onClick={reset}>Probar de nuevo</button>
      </div>
    </main>
  );
}
