"use client";
import { useEffect, useRef } from "react";

/** Después de un envío con errores, lleva el foco al primer campo inválido del formulario. */
export function useFocusInvalid(state: { fieldErrors?: Record<string, string> } | null) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state?.fieldErrors || !Object.keys(state.fieldErrors).length) return;
    ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);
  return ref;
}
