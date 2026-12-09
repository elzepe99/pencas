// Códigos de invitación: 4 letras + guion + 2 dígitos ("AMIG-24"). Sin letras ambiguas.

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";

export function generateInviteCode(rand: () => number = Math.random): string {
  const pick = (s: string) => s[Math.floor(rand() * s.length)];
  return `${Array.from({ length: 4 }, () => pick(LETTERS)).join("")}-${pick(DIGITS)}${pick(DIGITS)}`;
}

/** Acepta el código suelto o el link completo (…/i/amig-24) y devuelve "AMIG-24". */
export function parseInviteInput(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const fromLink = s.match(/\/i\/([A-Za-z0-9-]+)\/?(?:[?#].*)?$/);
  const raw = (fromLink ? fromLink[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (raw.length < 4 || raw.length > 12) return null;
  return raw.length === 6 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
}
