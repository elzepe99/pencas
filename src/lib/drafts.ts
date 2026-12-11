/**
 * Pronósticos sin guardar. Quedan en el teléfono (localStorage) para no perderlos al cambiar de pantalla,
 * separados por usuario y por una semana como máximo. Si el navegador no deja guardar, la app sigue igual.
 */
export type Draft = { home: number | null; away: number | null };
type Stored = Record<string, Draft & { at: number }>;

const PREFIX = "penca:borradores:";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const key = (userId: string) => `${PREFIX}${userId}`;
const goal = (v: unknown) => v === null || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 30);

function parse(raw: string | null, now: number): Stored {
  const out: Stored = {};
  try {
    const data: unknown = JSON.parse(raw || "{}");
    if (!data || typeof data !== "object") return out;
    for (const [id, d] of Object.entries(data as Record<string, Partial<Draft & { at: number }>>)) {
      if (d && goal(d.home) && goal(d.away) && typeof d.at === "number" && now - d.at < MAX_AGE_MS) out[id] = { home: d.home!, away: d.away!, at: d.at };
    }
  } catch {
    // datos rotos: se ignoran
  }
  return out;
}

/** Texto guardado tal cual: sirve de "foto" para useSyncExternalStore (no cambia si no cambian los datos). */
export function readDraftsRaw(storage: Storage, userId: string): string {
  try {
    return storage.getItem(key(userId)) ?? "";
  } catch {
    return "";
  }
}

/** Borradores vigentes a partir del texto guardado. */
export function parseDrafts(raw: string | null, now = Date.now()): Record<string, Draft> {
  return Object.fromEntries(Object.entries(parse(raw, now)).map(([id, { home, away }]) => [id, { home, away }]));
}

export const loadDrafts = (storage: Storage, userId: string, now = Date.now()) => parseDrafts(readDraftsRaw(storage, userId), now);

const listeners = new Set<() => void>();

/** Avisa cuando cambian los borradores, en esta pestaña o en otra. */
export function subscribeDrafts(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => { if (!e.key || e.key.startsWith(PREFIX)) onChange(); };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

function write(storage: Storage, userId: string, data: Stored) {
  try {
    if (Object.keys(data).length) storage.setItem(key(userId), JSON.stringify(data));
    else storage.removeItem(key(userId));
  } catch {
    // Sin lugar o modo privado: el borrador vive solo en la pantalla, como antes.
  }
  for (const l of listeners) l();
}

/** Guarda un borrador (y de paso tira los vencidos). */
export function storeDraft(storage: Storage, userId: string, matchId: string, draft: Draft, now = Date.now()) {
  const data = parse(readDraftsRaw(storage, userId), now);
  data[matchId] = { ...draft, at: now };
  write(storage, userId, data);
}

export function clearDrafts(storage: Storage, userId: string, matchIds: string[], now = Date.now()) {
  if (!matchIds.length) return;
  const data = parse(readDraftsRaw(storage, userId), now);
  for (const id of matchIds) delete data[id];
  write(storage, userId, data);
}

/** localStorage si existe y se puede usar. */
export function browserStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}
