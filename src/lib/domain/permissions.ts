import type { GlobalRole, GroupRole } from "./types";

// Espejo en TypeScript de las políticas RLS. La UI lo usa para mostrar u ocultar acciones;
// la base valida igual (RLS + funciones), nunca confiamos solo en esto.

export type Action =
  | "predict"
  | "group.create"
  | "group.join"
  | "group.edit" // puntaje, premio, nombre
  | "group.removeMember"
  | "group.regenerateCode"
  | "group.delete"
  | "tournament.manage" // crear y editar torneos, fases y partidos
  | "match.editResult" // cargar o corregir a mano, forzar sync
  | "user.setGlobalRole";

export interface Actor {
  id: string;
  role: GlobalRole;
}

export interface GroupContext {
  /** Rol del actor en el grupo, o null si no es miembro. */
  membershipRole: GroupRole | null;
}

export function can(actor: Actor | null, action: Action, ctx: GroupContext = { membershipRole: null }): boolean {
  if (!actor) return false;
  const globalAdmin = actor.role === "admin";
  switch (action) {
    case "predict":
    case "group.create":
    case "group.join":
      return true;
    case "group.edit":
    case "group.removeMember":
    case "group.regenerateCode":
    case "group.delete":
      return globalAdmin || ctx.membershipRole === "admin";
    case "tournament.manage":
    case "match.editResult":
    case "user.setGlobalRole":
      return globalAdmin;
  }
}

/** Un admin global no puede sacarse el rol a sí mismo (evita quedarse sin admins). */
export function canChangeRole(actor: Actor | null, targetUserId: string): boolean {
  return can(actor, "user.setGlobalRole") && actor!.id !== targetUserId;
}
