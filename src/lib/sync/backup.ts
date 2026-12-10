import type { KnownMatch } from "./client";
import type { MappedFixture } from "./mapping";
import { mapApiFixture } from "./mapping";
import type { ApiFixture } from "./types";

// La fuente de respaldo usa otros ids y otros nombres de equipos. Acá se busca qué partido guardado es cada uno.
// Solo completa lo que falta: no crea partidos, no cambia horarios ni equipos, y no toca resultados ya cargados.

const MAX_GAP_MS = 36 * 3600 * 1000;

/** Palabras que no distinguen a un equipo de otro. */
const NOISE = new Set(["club", "fc", "sc", "cf", "ca", "cd", "fbc", "de", "del", "la", "el", "los", "da", "do", "deportivo", "deportes", "atletico", "sporting", "sport", "montevideo"]);
/** Equipos con nombres que no comparten ninguna palabra o usan abreviaturas. */
const ALIAS: Record<string, string> = { ldu: "liga", mg: "mineiro" };

export function teamWords(name: string): Set<string> {
  const words = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/'/g, "").split(/[^a-z0-9]+/).filter(Boolean).map((w) => ALIAS[w] ?? w);
  const strong = words.filter((w) => !NOISE.has(w));
  return new Set(strong.length ? strong : words);
}

/** 0 = nada en común · 1 = mismas palabras. */
export function teamSimilarity(a: string, b: string): number {
  const x = teamWords(a), y = teamWords(b);
  const common = [...x].filter((w) => y.has(w)).length;
  return common / Math.max(1, x.size + y.size - common);
}

export interface BackupMatch { stored: KnownMatch; incoming: MappedFixture }

/** Empareja por equipos (en cualquier orden) y fecha cercana. Si hay dudas, el partido queda afuera. */
export function matchBackup(fixtures: ApiFixture[], known: KnownMatch[]): BackupMatch[] {
  const pairs: { f: ApiFixture; k: KnownMatch; score: number; flipped: boolean }[] = [];
  for (const f of fixtures) {
    if (!f.teams.home.id || !f.teams.away.id) continue;
    for (const k of known) {
      if (!k.kickoffAt || !k.homeName || !k.awayName) continue;
      const gap = Math.abs(Date.parse(f.fixture.date) - Date.parse(k.kickoffAt));
      if (gap > MAX_GAP_MS) continue;
      const score = (h: string, a: string) => { const x = teamSimilarity(h, k.homeName!), y = teamSimilarity(a, k.awayName!); return x && y ? x + y : 0; };
      const straight = score(f.teams.home.name, f.teams.away.name);
      const flipped = score(f.teams.away.name, f.teams.home.name);
      const best = Math.max(straight, flipped);
      if (best) pairs.push({ f, k, score: best - gap / MAX_GAP_MS / 10, flipped: flipped > straight });
    }
  }
  pairs.sort((a, b) => b.score - a.score);
  const usedF = new Set<ApiFixture>(), usedK = new Set<KnownMatch>();
  const out: BackupMatch[] = [];
  for (const p of pairs) {
    if (usedF.has(p.f) || usedK.has(p.k)) continue;
    usedF.add(p.f);
    usedK.add(p.k);
    const m = mapApiFixture(p.f);
    out.push({
      stored: p.k,
      incoming: {
        ...m, kickoffAt: p.k.kickoffAt, homeApiTeamId: null, awayApiTeamId: null,
        homeGoals90: p.flipped ? m.awayGoals90 : m.homeGoals90, awayGoals90: p.flipped ? m.homeGoals90 : m.awayGoals90,
      },
    });
  }
  return out;
}

/** El respaldo no toca lo cargado a mano ni los partidos que ya tienen resultado. */
export const backupAdds = ({ stored, incoming }: BackupMatch) =>
  !stored.manualOverride && !(stored.status === "finished" && stored.home != null) && incoming.status !== "scheduled";
