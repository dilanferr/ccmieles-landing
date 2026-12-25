/**
 * RBAC del panel: qué pestañas puede abrir cada rol. Es la ÚNICA fuente de
 * estas reglas: AdminShell filtra con ellas el menú y el buscador, y el
 * Dashboard decide si un atajo lleva a una pestaña. Antes el Dashboard tenía
 * una copia a mano y las dos listas podían desalinearse.
 *
 * Es defensa en la interfaz: la barrera real es la RLS de cada tabla.
 * Módulo puro (sin "use client" ni React): se prueba en
 * tests/unit/permisos-panel.test.ts con la matriz completa rol × pestaña.
 */

import type { Rol, TabId } from "./types";

// Record<Rol, …> y Record<TabId, …>: TypeScript exige una entrada por cada
// rol y cada pestaña, así que estas listas no pueden quedar incompletas si
// types.ts crece.

/** Nombre visible de cada rol (Usuarios y Roles). */
export const ETIQUETA_ROL: Readonly<Record<Rol, string>> = {
  admin: "Admin",
  pastor: "Pastor",
  tesorero: "Tesorero",
  lider: "Líder / Servidor",
  secretaria: "Secretaría",
  intercesion: "Intercesión",
  logistica: "Logística",
};

/**
 * Nombre visible de cada pestaña, en el orden del menú. Viven aquí (y no en
 * AdminShell) para que Usuarios y Roles describa el acceso de cada rol con
 * los mismos nombres del menú sin importar AdminShell, que importa a
 * UsuariosModule (sería un import circular).
 */
export const ETIQUETA_PESTANA: Readonly<Record<TabId, string>> = {
  impacto: "Impacto del Ministerio",
  dashboard: "Dashboard",
  analiticas: "Analíticas",
  noticias: "Noticias / Blog",
  clasificados: "Comunidad",
  eventos: "Eventos y Cultos",
  servicios: "Servicios semanales",
  turnos: "Turnos y Servidores",
  asistencia: "Asistencia y Check-in",
  inventario: "Inventario y Bienes",
  peticiones: "Peticiones",
  visitas: "Quiero visitar",
  miembros: "Fichas de Miembros",
  consolidacion: "Consolidación",
  cuidado: "Cuidado Pastoral",
  finanzas: "Finanzas",
  multimedia: "Multimedia",
  seo: "SEO",
  config: "Configuración",
  usuarios: "Usuarios y Roles",
  auditoria: "Auditoría",
  papelera: "Papelera",
};

/** Todos los roles del panel. */
export const ROLES_PANEL = Object.keys(ETIQUETA_ROL) as readonly Rol[];

/** Todas las pestañas del panel, en el orden del menú. */
export const PESTANAS = Object.keys(ETIQUETA_PESTANA) as readonly TabId[];

/** admin y pastor ven TODO. */
export const ROLES_TOTALES: readonly Rol[] = ["admin", "pastor"];

/** El resto de los roles sólo ve las pestañas listadas aquí. */
export const ACCESO_EXTRA: Readonly<Partial<Record<TabId, readonly Rol[]>>> = {
  dashboard: ["tesorero", "lider", "secretaria", "intercesion", "logistica"],
  servicios: ["lider", "secretaria", "logistica"],
  turnos: ["lider", "logistica"],
  asistencia: ["lider", "secretaria"],
  inventario: ["logistica"],
  miembros: ["secretaria"],
  consolidacion: ["lider", "secretaria"],
  cuidado: ["secretaria"],
  finanzas: ["tesorero"],
  peticiones: ["intercesion"],
};

/**
 * ¿Es un rol del panel? El rol viene de la BD (mi_rol / perfiles): sólo se
 * aceptan claves PROPIAS, nunca "__proto__" o "constructor".
 */
export function esRol(x: unknown): x is Rol {
  return typeof x === "string" && Object.prototype.hasOwnProperty.call(ETIQUETA_ROL, x);
}

/** ¿Puede este rol abrir esta pestaña? */
export function puedeVer(rol: Rol, id: TabId): boolean {
  if (ROLES_TOTALES.includes(rol)) return true;
  // Sólo claves propias: con ACCESO_EXTRA[id], una pestaña "constructor"
  // devolvía una función de Object.prototype y .includes() lanzaba.
  if (!Object.prototype.hasOwnProperty.call(ACCESO_EXTRA, id)) return false;
  return ACCESO_EXTRA[id]?.includes(rol) ?? false;
}

/** Las pestañas que este rol puede abrir, en el orden del menú. */
export function pestanasDeRol(rol: Rol): TabId[] {
  return PESTANAS.filter((id) => puedeVer(rol, id));
}

/**
 * Qué puede abrir un rol, en una línea: "Acceso total" para admin y pastor;
 * para el resto, los nombres del menú de sus pestañas. Sale de puedeVer, así
 * que la descripción no puede quedar desalineada con el acceso real.
 */
export function resumenAcceso(rol: Rol): string {
  if (ROLES_TOTALES.includes(rol)) return "Acceso total";
  const nombres = pestanasDeRol(rol).map((id) => ETIQUETA_PESTANA[id]);
  return nombres.length > 0 ? nombres.join(" · ") : "Sin acceso al panel";
}
