import { describe, it, expect } from "vitest";
import {
  ETIQUETA_PESTANA,
  ETIQUETA_ROL,
  PESTANAS,
  ROLES_PANEL,
  pestanasDeRol,
  puedeVer,
  resumenAcceso,
} from "@/app/(admin)/admin/_components/permisos-panel";
import type { Rol, TabId } from "@/app/(admin)/admin/_components/types";

/*
 * Usuarios y Roles describe qué puede abrir cada rol. Antes eran textos a
 * mano ("Dashboard + Fichas + Servicios") que no coincidían con el acceso
 * real: Secretaría también ve Asistencia, Consolidación y Cuidado; Líder
 * también ve Asistencia y Consolidación. Ahora la descripción sale de
 * puedeVer() y de los nombres del menú (ETIQUETA_PESTANA).
 */

const ESPERADO: Record<Rol, string> = {
  admin: "Acceso total",
  pastor: "Acceso total",
  tesorero: "Dashboard · Finanzas",
  lider: "Dashboard · Servicios semanales · Turnos y Servidores · Asistencia y Check-in · Consolidación",
  secretaria:
    "Dashboard · Servicios semanales · Asistencia y Check-in · Fichas de Miembros · Consolidación · Cuidado Pastoral",
  intercesion: "Dashboard · Peticiones",
  logistica: "Dashboard · Servicios semanales · Turnos y Servidores · Inventario y Bienes",
};

describe("Usuarios y Roles · descripción del acceso de cada rol", () => {
  it.each(Object.entries(ESPERADO))("%s → %s", (rol, texto) => {
    expect(resumenAcceso(rol as Rol)).toBe(texto);
  });

  it("Secretaría nombra Asistencia, Consolidación y Cuidado; Líder, Asistencia y Consolidación", () => {
    expect(pestanasDeRol("secretaria")).toEqual(
      expect.arrayContaining(["asistencia", "consolidacion", "cuidado"]),
    );
    expect(pestanasDeRol("lider")).toEqual(expect.arrayContaining(["asistencia", "consolidacion"]));
  });

  it("la descripción de cada rol parcial nombra exactamente las pestañas que puedeVer abre", () => {
    for (const rol of ROLES_PANEL) {
      if (resumenAcceso(rol) === "Acceso total") {
        expect(PESTANAS.every((id) => puedeVer(rol, id))).toBe(true);
        continue;
      }
      const nombradas = resumenAcceso(rol).split(" · ");
      const reales = PESTANAS.filter((id) => puedeVer(rol, id)).map((id) => ETIQUETA_PESTANA[id]);
      expect(nombradas).toEqual(reales);
    }
  });

  it("un rol desconocido no aparece con acceso", () => {
    for (const raro of ["__proto__", "constructor", "", "Admin"]) {
      expect(pestanasDeRol(raro as Rol)).toEqual([]);
      expect(resumenAcceso(raro as Rol)).toBe("Sin acceso al panel");
    }
  });
});

describe("Etiquetas de roles y pestañas", () => {
  it("cada rol tiene un nombre visible distinto y no vacío", () => {
    const nombres = ROLES_PANEL.map((r) => ETIQUETA_ROL[r]);
    expect(nombres.every((n) => n.trim().length > 0)).toBe(true);
    expect(new Set(nombres).size).toBe(nombres.length);
  });

  it("cada pestaña tiene un nombre visible distinto y no vacío, y ninguno contiene el separador", () => {
    const nombres = PESTANAS.map((id: TabId) => ETIQUETA_PESTANA[id]);
    expect(nombres).toHaveLength(22);
    expect(nombres.every((n) => n.trim().length > 0 && !n.includes(" · "))).toBe(true);
    expect(new Set(nombres).size).toBe(nombres.length);
  });

  it("las pestañas siguen el orden del menú", () => {
    expect(PESTANAS.slice(0, 3)).toEqual(["impacto", "dashboard", "analiticas"]);
    expect(PESTANAS.slice(-3)).toEqual(["usuarios", "auditoria", "papelera"]);
  });
});
