"use client";
import { useFocusInvalid } from "@/components/useFocusInvalid";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Moon, Sun } from "lucide-react";
import { setNotifyAction, setThemeAction, updateNameAction, type FormState } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { useToast } from "@/components/Toast";

export function ThemeSwitch({ theme }: { theme: "light" | "dark" }) {
  const [value, setValue] = useState(theme);
  const [, start] = useTransition();
  function apply(t: "light" | "dark") {
    setValue(t);
    const root = document.documentElement;
    // Sin transiciones durante el cambio de tema (si no, todo se "arrastra" a la vez)
    root.classList.add("theme-switching");
    root.dataset.theme = t;
    void root.offsetHeight;
    requestAnimationFrame(() => root.classList.remove("theme-switching"));
    try { localStorage.setItem("penca-theme", t); } catch { /* modo privado */ }
    start(() => setThemeAction(t));
  }
  return (
    <fieldset className="segmented">
      <legend className="sr-only">Tema</legend>
      <label><input type="radio" name="theme" value="light" checked={value === "light"} onChange={() => apply("light")} /><Sun size={18} aria-hidden="true" />Claro</label>
      <label><input type="radio" name="theme" value="dark" checked={value === "dark"} onChange={() => apply("dark")} /><Moon size={18} aria-hidden="true" />Oscuro</label>
    </fieldset>
  );
}

export function NotifySwitch({ k, label, hint, value }: { k: "notifyBeforeClose" | "notifyResults"; label: string; hint: string; value: boolean }) {
  const [on, setOn] = useState(value);
  const [, start] = useTransition();
  const toast = useToast();
  return (
    <label className="switch-row">
      <span>
        <span style={{ display: "block", fontWeight: 600 }}>{label}</span>
        <span className="t-caption t-secondary">{hint}</span>
      </span>
      <span className="switch">
        <input type="checkbox" role="switch" checked={on} onChange={(e) => {
          const v = e.target.checked;
          setOn(v);
          start(async () => {
            try { await setNotifyAction(k, v); } catch { setOn(!v); toast("No pudimos guardar el cambio. Probá de nuevo.", "error"); }
          });
        }} />
        <span aria-hidden="true" />
      </span>
    </label>
  );
}

export function NameForm({ name }: { name: string }) {
  const [state, action] = useActionState<FormState, FormData>(updateNameAction, null);
  const formRef = useFocusInvalid(state);
  const toast = useToast();
  useEffect(() => { if (state?.ok && state.message) toast(state.message); }, [state, toast]);
  const err = state?.fieldErrors?.name;
  return (
    <form ref={formRef} action={action} className="row" style={{ alignItems: "flex-start" }} noValidate>
      <label className="field grow">
        <span className="sr-only">Nombre para mostrar</span>
        <input className="input" name="name" defaultValue={name} maxLength={40} autoComplete="nickname" aria-invalid={!!err} aria-describedby={err ? "e-name" : undefined} />
        {err && <span id="e-name" className="field-error">{err}</span>}
      </label>
      <SubmitButton className="btn btn-secondary" pendingLabel="Guardando…">Guardar</SubmitButton>
    </form>
  );
}
