/** Se ve al instante al cambiar de pantalla, mientras llegan los datos. */
export default function Loading() {
  return (
    <div role="status">
      <span className="sr-only">Cargando…</span>
      <div className="skeleton" style={{ blockSize: "2.25rem", inlineSize: "45%", marginBlockEnd: "var(--space-6)" }} />
      <div className="stack gap-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ blockSize: "5.5rem" }} />)}
      </div>
    </div>
  );
}
