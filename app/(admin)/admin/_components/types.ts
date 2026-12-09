export type TabId =
  | "impacto"
  | "dashboard"
  | "analiticas"
  | "noticias"
  | "clasificados"
  | "eventos"
  | "servicios"
  | "turnos"
  | "asistencia"
  | "inventario"
  | "miembros"
  | "consolidacion"
  | "cuidado"
  | "finanzas"
  | "peticiones"
  | "visitas"
  | "multimedia"
  | "seo"
  | "usuarios"
  | "auditoria"
  | "papelera"
  | "config";

/** Roles del panel (RBAC). admin y pastor tienen acceso total. */
export type Rol =
  | "admin"
  | "pastor"
  | "tesorero"
  | "lider"
  | "secretaria"
  | "intercesion"
  | "logistica";
