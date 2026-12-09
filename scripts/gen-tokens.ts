// Genera src/app/tokens.css: rampas OKLCH (neutral fría, acento azul y estados) y tokens semánticos
// para tema claro y oscuro. Mide contraste de los pares que se renderizan y falla si alguno no llega.
// Uso: npx tsx scripts/gen-tokens.ts
import { converter, formatHex, wcagContrast, clampChroma, type Oklch } from "culori";
import { writeFileSync } from "node:fs";
import path from "node:path";

const toOklch = converter("oklch");
const fmt = (c: Oklch) => `oklch(${c.l.toFixed(3)} ${c.c.toFixed(3)} ${(c.h ?? 0).toFixed(1)})`;
const hex = (c: Oklch) => formatHex(clampChroma(c, "oklch"))!;

// 12 pasos por rol (modelo Radix). L por paso; la punta clara con pasos finos.
const L_LIGHT = [0.985, 0.968, 0.945, 0.92, 0.895, 0.865, 0.81, 0.72, 0.55, 0.5, 0.45, 0.22];
const L_DARK = [0.16, 0.19, 0.225, 0.255, 0.285, 0.32, 0.38, 0.47, 0.62, 0.67, 0.8, 0.95];
// Cuánta croma (proporción del máximo del tono) por paso: pico a mitad de rampa.
const C_CURVE = [0.08, 0.14, 0.22, 0.3, 0.38, 0.46, 0.56, 0.7, 1, 1, 0.82, 0.5];

function ramp(hue: number, maxC: number, Ls: number[], fixed9?: string): Oklch[] {
  const steps = Ls.map((l, i) => clampChroma({ mode: "oklch", l, c: maxC * C_CURVE[i], h: hue } as Oklch, "oklch") as Oklch);
  if (fixed9) { const f = toOklch(fixed9)!; steps[8] = f as Oklch; steps[9] = { ...(f as Oklch), l: (f as Oklch).l + (Ls === L_LIGHT ? -0.06 : 0.05) }; }
  return steps;
}
function neutral(Ls: number[]): Oklch[] {
  return Ls.map((l, i) => ({ mode: "oklch", l, c: i < 2 ? 0.004 : 0.012, h: 262 } as Oklch));
}

const light = {
  neutral: neutral(L_LIGHT),
  accent: ramp(263, 0.22, L_LIGHT, "#2563eb"),
  success: ramp(152, 0.16, L_LIGHT),
  warning: ramp(68, 0.17, L_LIGHT),
  danger: ramp(25, 0.2, L_LIGHT),
  gold: ramp(88, 0.16, L_LIGHT),
};
const dark = {
  neutral: neutral(L_DARK),
  accent: ramp(264, 0.18, L_DARK, "#4a80f0"),
  success: ramp(152, 0.14, L_DARK),
  warning: ramp(68, 0.15, L_DARK),
  danger: ramp(25, 0.17, L_DARK),
  gold: ramp(88, 0.14, L_DARK),
};
// Ajustes de rol: textos de estado más oscuros en claro / más claros en oscuro.
light.success[10] = { ...light.success[10], l: 0.47 };
light.warning[10] = { ...light.warning[10], l: 0.5 };
light.gold[10] = { ...light.gold[10], l: 0.5 };
light.danger[10] = { ...light.danger[10], l: 0.5 };
light.accent[10] = { ...light.accent[10], l: 0.48 };
dark.accent[10] = { ...dark.accent[10], l: 0.78 };

type Theme = typeof light;
function block(t: Theme, mode: "light" | "dark") {
  const v: string[] = [];
  for (const [name, r] of Object.entries(t)) r.forEach((c, i) => v.push(`  --${name}-${i + 1}: ${fmt(c)};`));
  const sem = (n: string, val: string) => v.push(`  --color-${n}: ${val};`);
  const N = (i: number) => `var(--neutral-${i})`;
  sem("bg-page", N(mode === "light" ? 2 : 1));
  sem("bg-surface", mode === "light" ? "oklch(1 0 0)" : N(2));
  sem("bg-raised", mode === "light" ? "oklch(1 0 0)" : N(3));
  sem("bg-sunken", N(mode === "light" ? 3 : 1));
  sem("bg-hover", N(4));
  sem("bg-active", N(5));
  sem("bg-overlay", mode === "light" ? "oklch(0.22 0.02 262 / 0.5)" : "oklch(0.05 0.01 262 / 0.7)");
  sem("bg-scoreboard", mode === "light" ? "oklch(0.24 0.035 262)" : "oklch(0.12 0.02 262)");
  sem("bg-scoreboard-cell", mode === "light" ? "oklch(0.31 0.04 262)" : "oklch(0.21 0.03 262)");
  sem("text-scoreboard", "oklch(0.98 0.005 262)");
  sem("text-scoreboard-dim", mode === "light" ? "oklch(0.8 0.02 262)" : "oklch(0.75 0.02 262)");
  sem("text-primary", N(12));
  sem("text-secondary", N(mode === "light" ? 10 : 11));
  sem("text-disabled", N(8));
  sem("text-inverse", mode === "light" ? N(1) : N(1));
  // En oscuro el azul #4a80f0 no llega a 4.5:1 con blanco: el texto sobre acento pasa a tinta oscura.
  sem("text-on-accent", mode === "light" ? "oklch(1 0 0)" : N(1));
  sem("border-subtle", N(6));
  sem("border-default", N(7));
  sem("border-strong", N(9)); // bordes de inputs y controles: ≥ 3:1
  sem("separator", N(6));
  sem("focus-ring", "var(--accent-9)");
  // "En vivo": rol propio (apunta a primitivas de rojo y oro), no se toma prestado el de peligro
  sem("live-subtle", "var(--danger-3)");
  sem("live-text", "var(--danger-11)");
  sem("live-score", "oklch(0.86 0.15 85)");
  for (const s of ["accent", "success", "warning", "danger", "gold"]) {
    sem(`${s}-subtle`, `var(--${s}-${mode === "light" ? 3 : 3})`);
    sem(`${s}-border`, `var(--${s}-7)`);
    sem(`${s}-solid`, `var(--${s}-9)`);
    sem(`${s}-solid-hover`, `var(--${s}-10)`);
    sem(`${s}-text`, `var(--${s}-11)`);
  }
  return v.join("\n");
}

// ─── Contraste de pares renderizados ───
type Pair = [string, Oklch | string, Oklch | string, number];
const white = "#ffffff";
function pairs(t: Theme, mode: "light" | "dark"): Pair[] {
  const surface = mode === "light" ? white : t.neutral[1];
  const page = mode === "light" ? t.neutral[1] : t.neutral[0];
  const board = mode === "light" ? "oklch(0.24 0.035 262)" : "oklch(0.12 0.02 262)";
  const cell = mode === "light" ? "oklch(0.31 0.04 262)" : "oklch(0.21 0.03 262)";
  return [
    ["texto principal / superficie", t.neutral[11], surface, 4.5],
    ["texto principal / página", t.neutral[11], page, 4.5],
    ["texto secundario / superficie", mode === "light" ? t.neutral[9] : t.neutral[10], surface, 4.5],
    ["texto secundario / página", mode === "light" ? t.neutral[9] : t.neutral[10], page, 4.5],
    ["texto secundario / hundido", mode === "light" ? t.neutral[9] : t.neutral[10], mode === "light" ? t.neutral[2] : t.neutral[0], 4.5],
    ["texto sobre acento / acento sólido", mode === "light" ? white : t.neutral[0], t.accent[8], 4.5],
    ["texto sobre acento / acento hover", mode === "light" ? white : t.neutral[0], t.accent[9], 4.5],
    ["texto acento / superficie", t.accent[10], surface, 4.5],
    ["texto acento / acento sutil", t.accent[10], t.accent[2], 4.5],
    ["texto éxito / éxito sutil", t.success[10], t.success[2], 4.5],
    ["texto aviso / aviso sutil", t.warning[10], t.warning[2], 4.5],
    ["texto peligro / peligro sutil", t.danger[10], t.danger[2], 4.5],
    ["texto peligro / superficie", t.danger[10], surface, 4.5],
    ["texto oro / oro sutil", t.gold[10], t.gold[2], 4.5],
    ["texto oro / superficie", t.gold[10], surface, 4.5],
    ["marcador: dígitos / celda", "oklch(0.98 0.005 262)", cell, 4.5],
    ["marcador: secundario / panel", mode === "light" ? "oklch(0.8 0.02 262)" : "oklch(0.75 0.02 262)", board, 4.5],
    ["borde de input / superficie (3:1)", t.neutral[8], surface, 3],
    ["texto sobre peligro / peligro sólido", mode === "light" ? white : t.neutral[0], t.danger[8], 4.5],
    ["texto sobre éxito sólido", mode === "light" ? white : t.neutral[0], t.success[8], 4.5],
    ["anillo de foco / superficie (3:1)", t.accent[8], surface, 3],
    ["anillo de foco / página (3:1)", t.accent[8], page, 3],
  ];
}

const report: string[] = [];
let failed = 0;
for (const [mode, t] of [["light", light], ["dark", dark]] as const) {
  for (const [name, fg, bg, min] of pairs(t, mode)) {
    const ratio = wcagContrast(typeof fg === "string" ? fg : hex(fg), typeof bg === "string" ? bg : hex(bg));
    const ok = ratio >= min;
    if (!ok) failed++;
    report.push(`${ok ? "✓" : "✗"} ${mode.padEnd(5)} ${name.padEnd(36)} ${ratio.toFixed(2)}:1 (mín ${min})`);
  }
}

const css = `/* GENERADO por scripts/gen-tokens.ts — no editar a mano.
   Primitivas por tono y paso (modelo de 12 pasos por rol) + tokens semánticos por rol.
   Los componentes usan solo --color-*. Cambio de tema: atributo data-theme en <html>. */
:root, [data-theme="light"] {
  color-scheme: light;
${block(light, "light")}
}
[data-theme="dark"] {
  color-scheme: dark;
${block(dark, "dark")}
}
`;
writeFileSync(path.resolve(__dirname, "../src/app/tokens.css"), css);
writeFileSync(path.resolve(__dirname, "../docs/contrast-report.txt"), report.join("\n") + "\n");
console.log(report.join("\n"));
if (failed) { console.error(`\n${failed} pares no llegan al mínimo`); process.exit(1); }
