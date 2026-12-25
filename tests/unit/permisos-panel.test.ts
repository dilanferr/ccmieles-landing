import { describe, it, expect } from "vitest";
import {
  ACCESO_EXTRA,
  PESTANAS,
  ROLES_PANEL,
  ROLES_TOTALES,
  esRol,
  puedeVer,
} from "@/app/(admin)/admin/_components/permisos-panel";
import type { Rol, TabId } from "@/app/(admin)/admin/_components/types";

/*
 * Matriz completa rol × pestaña, escrita a mano a partir del RBAC que tenía
 * AdminShell (ROLES_TOTALES + ACCESO_EXTRA) antes de moverlo a
 * permisos-panel.ts. Si cambia el acceso de un rol, este test debe cambiar
 * a propósito.
 */
const TODAS_LAS_PESTANAS: TabId[] = [
  "impacto",
  "dashboard",
  "analiticas",
  "noticias",
  "clasificados",
  "eventos",
  "servicios",
  "turnos",
  "asistencia",
  "inventario",
  "miembros",
  "consolidacion",
  "cuidado",
  "finanzas",
  "peticiones",
  "visitas",
  "multimedia",
  "seo",
  "usuarios",
  "auditoria",
  "papelera",
  "config",
];

const ESPERADO: Record<Rol, TabId[]> = {
  admin: TODAS_LAS_PESTANAS,
  pastor: TODAS_LAS_PESTANAS,
  tesorero: ["dashboard", "finanzas"],
  lider: ["dashboard", "servicios", "turnos", "asistencia", "consolidacion"],
  secretaria: ["dashboard", "servicios", "asistencia", "miembros", "consolidacion", "cuidado"],
  intercesion: ["dashboard", "peticiones"],
  logistica: ["dashboard", "servicios", "turnos", "inventario"],
};

describe("permisos-panel · listas", () => {
  it("PESTANAS son todas las pestañas del panel, sin repetir", () => {
    expect([...PESTANAS].sort()).toEqual([...TODAS_LAS_PESTANAS].sort());
    expect(new Set(PESTANAS).size).toBe(PESTANAS.length);
  });

  it("ROLES_PANEL son los 7 roles y sólo admin/pastor tienen acceso total", () => {
    expect([...ROLES_PANEL].sort()).toEqual(Object.keys(ESPERADO).sort());
    expect([...ROLES_TOTALES].sort()).toEqual(["admin", "pastor"]);
  });

  it("ACCESO_EXTRA no nombra roles totales ni roles o pestañas desconocidos", () => {
    for (const [tab, roles] of Object.entries(ACCESO_EXTRA)) {
      expect(TODAS_LAS_PESTANAS).toContain(tab);
      for (const r of roles ?? []) {
        expect(esRol(r)).toBe(true);
        expect(ROLES_TOTALES).not.toContain(r);
      }
    }
  });
});

describe("puedeVer · matriz rol × pestaña", () => {
  const casos = (Object.keys(ESPERADO) as Rol[]).flatMap((rol) =>
    TODAS_LAS_PESTANAS.map((tab) => [rol, tab, ESPERADO[rol].includes(tab)] as const),
  );
  it.each(casos)("%s · %s → %s", (rol, tab, esperado) => {
    expect(puedeVer(rol, tab)).toBe(esperado);
  });

  it("la matriz cubre 7 roles × 22 pestañas", () => {
    expect(casos).toHaveLength(7 * 22);
  });
});

describe("puedeVer · valores que no son roles ni pestañas", () => {
  const raros = ["__proto__", "constructor", "toString", "hasOwnProperty", "", "Admin"];

  it("un rol desconocido no ve ninguna pestaña", () => {
    for (const rol of raros) {
      for (const tab of TODAS_LAS_PESTANAS) {
        expect(puedeVer(rol as Rol, tab)).toBe(false);
      }
    }
  });

  it("una pestaña con nombre de Object.prototype no rompe ni abre nada a roles parciales", () => {
    for (const tab of raros) {
      for (const rol of ["tesorero", "lider", "secretaria", "intercesion", "logistica"] as Rol[]) {
        expect(puedeVer(rol, tab as TabId)).toBe(false);
      }
    }
  });
});

describe("esRol", () => {
  it("acepta sólo los roles del panel", () => {
    for (const r of Object.keys(ESPERADO)) expect(esRol(r)).toBe(true);
    for (const r of ["__proto__", "constructor", "", "ADMIN", null, undefined, 1]) {
      expect(esRol(r)).toBe(false);
    }
  });
});
