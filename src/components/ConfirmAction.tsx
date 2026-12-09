"use client";
import { useId, useRef, type ReactNode } from "react";

/**
 * Acción destructiva con confirmación en un <dialog> nativo (atrapa el foco, Escape cierra,
 * devuelve el foco al disparador). El título nombra acción y objeto; el botón repite la consecuencia.
 */
export function ConfirmAction(props: {
  trigger: ReactNode;
  triggerClassName?: string;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  action: (formData: FormData) => void | Promise<void>;
  hidden?: Record<string, string>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button type="button" className={props.triggerClassName ?? "btn btn-danger"} onClick={() => ref.current?.showModal()}>
        {props.trigger}
      </button>
      <dialog ref={ref} className="sheet" aria-labelledby={`${id}-t`} aria-describedby={`${id}-b`}>
        <form action={props.action} className="sheet-body" onSubmit={() => ref.current?.close()}>
          {Object.entries(props.hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <h2 id={`${id}-t`} className="t-title">{props.title}</h2>
          <div id={`${id}-b`} className="t-body-sm t-secondary">{props.body}</div>
          <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-secondary" onClick={() => ref.current?.close()}>Cancelar</button>
            <button type="submit" className="btn btn-danger">{props.confirmLabel}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
