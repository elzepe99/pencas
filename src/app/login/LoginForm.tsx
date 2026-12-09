"use client";
import { useFocusInvalid } from "@/components/useFocusInvalid";
import { useActionState, useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/browser";
import { passwordLoginAction, type FormState } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function LoginForm() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [state, action] = useActionState<FormState, FormData>(passwordLoginAction, null);
  const formRef = useFocusInvalid(state);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const fe = state?.fieldErrors ?? {};

  async function google() {
    setGoogleError(null);
    const { error } = await createSupabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setGoogleError("No pudimos abrir Google. Revisá que el login con Google esté configurado (ver README).");
  }

  return (
    <div className="stack gap-4">
      <button type="button" className="btn btn-secondary btn-lg google-btn" onClick={google}>
        <GoogleIcon /> Continuar con Google
      </button>
      {googleError && <p className="field-error" role="alert">{googleError}</p>}
      <div className="divider">o con usuario y contraseña</div>
      <form ref={formRef} action={action} className="card card-pad stack gap-4" noValidate>
        <input type="hidden" name="mode" value={mode} />
        {mode === "signup" && (
          <label className="field">
            <span className="field-label">Tu nombre</span>
            <input className="input" name="name" autoComplete="name" placeholder="Leo" aria-invalid={!!fe.name} aria-describedby={fe.name ? "e-name" : undefined} />
            {fe.name && <span id="e-name" className="field-error">{fe.name}</span>}
          </label>
        )}
        <label className="field">
          <span className="field-label">Usuario</span>
          <input className="input" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="leo_10" aria-invalid={!!fe.username} aria-describedby={fe.username ? "e-user" : "h-user"} />
          {fe.username ? <span id="e-user" className="field-error">{fe.username}</span> : mode === "signup" && <span id="h-user" className="field-hint">Minúsculas, números, punto o guion bajo.</span>}
        </label>
        <label className="field">
          <span className="field-label">Contraseña</span>
          <input className="input" type="password" name="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} aria-invalid={!!fe.password} aria-describedby={fe.password ? "e-pass" : "h-pass"} />
          {fe.password ? <span id="e-pass" className="field-error">{fe.password}</span> : <span id="h-pass" className="field-hint">Al menos 8 caracteres.</span>}
        </label>
        {state?.error && <p className="notice notice-danger" role="alert">{state.error}</p>}
        <SubmitButton className="btn btn-primary btn-lg" pendingLabel={mode === "signup" ? "Creando cuenta…" : "Entrando…"}>
          {mode === "signup" ? "Crear cuenta" : "Entrar"}
        </SubmitButton>
        <button type="button" className="link-btn" style={{ alignSelf: "center" }} onClick={() => setMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "No tengo cuenta: crear una" : "Ya tengo cuenta: entrar"}
        </button>
        <p className="t-caption t-secondary">¿Te olvidaste la contraseña? Pedile a un admin que te la resetee.</p>
      </form>
    </div>
  );
}
