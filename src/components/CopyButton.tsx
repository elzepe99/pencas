"use client";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useToast } from "./Toast";

export function CopyButton({ text, label = "Copiar link", done = "Link copiado" }: { text: string; label?: string; done?: string }) {
  const toast = useToast();
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-primary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setOk(true);
          toast(done);
          setTimeout(() => setOk(false), 2000);
        } catch {
          toast("No pudimos copiar. Mantené apretado el link para copiarlo a mano.", "error");
        }
      }}
    >
      <span className="icon-swap" data-on={ok}>
        <Copy size={18} aria-hidden="true" />
        <Check size={18} aria-hidden="true" />
      </span>
      {label}
    </button>
  );
}
