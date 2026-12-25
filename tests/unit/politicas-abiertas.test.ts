import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { ROLES_PANEL, puedeVer } from "@/app/(admin)/admin/_components/permisos-panel";

/*
 * supabase/cerrar-politicas-abiertas.sql cierra la escritura de
 * site_settings (la configuración del sitio) y deja en peticiones_oracion
 * sólo las tres políticas oficiales. Estos tests lo mantienen alineado con
 * el panel, con security-hardening-rls.sql y con el diagnóstico de
 * reparacion-2026-12.sql.
 */

const leer = (archivo: string) =>
  readFileSync(path.join(process.cwd(), "supabase", archivo), "utf8");

/** El script sin comentarios `--` ni de bloque. */
const sinComentarios = (sql: string) =>
  sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

const CERRAR = sinComentarios(leer("cerrar-politicas-abiertas.sql"));
const REPARACION = sinComentarios(leer("reparacion-2026-12.sql"));
const HARDENING = sinComentarios(leer("security-hardening-rls.sql"));
const CONTACTO = sinComentarios(leer("peticiones-contacto.sql"));

const PETICIONES_OFICIALES = [
  "peticiones_insert_publico",
  "peticiones_lectura_rol",
  "peticiones_update_rol",
];

/** El `create policy "nombre" on public.tabla … ;` del script. */
function definicion(sql: string, tabla: string, nombre: string): string {
  const m = sql.match(new RegExp(`create policy "${nombre}" on public\\.${tabla}\\b[\\s\\S]*?;`, "i"));
  expect(m, `falta la política ${tabla}.${nombre}`).not.toBeNull();
  return m![0];
}

/** La definición con los espacios normalizados, para comparar entre scripts. */
const normalizada = (sql: string, tabla: string, nombre: string) =>
  definicion(sql, tabla, nombre).replace(/\s+/g, " ").toLowerCase();

/** Roles de cada `mi_rol() in (…)` (o `(select … mi_rol()) in (…)`) de una política. */
function rolesDePolitica(sql: string, tabla: string, nombre: string): Set<string> {
  const roles = new Set<string>();
  for (const lista of definicion(sql, tabla, nombre).matchAll(/mi_rol\(\)\)?\s*in\s*\(([^)]*)\)/gi)) {
    for (const r of lista[1].matchAll(/'([^']+)'/g)) roles.add(r[1]);
  }
  return roles;
}

/** Nombres de las políticas que el script crea en una tabla. */
const politicasCreadas = (sql: string, tabla: string) =>
  [...sql.matchAll(new RegExp(`create policy "([^"]+)" on public\\.${tabla}\\b`, "gi"))]
    .map((m) => m[1])
    .sort();

/** Las políticas que el bucle de borrado de una tabla deja en pie. */
function politicasQueConserva(sql: string, tabla: string): string[] {
  const bucles = [
    ...sql.matchAll(new RegExp(`tablename = '${tabla}'\\s+and policyname not in \\(([^)]*)\\)`, "gi")),
  ];
  expect(bucles, `falta el bucle de borrado de ${tabla}`).toHaveLength(1);
  return [...bucles[0][1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
}

/** Pares (tabla, política) de la lista de políticas abiertas esperadas. */
function politicasEsperadas(sql: string): string[] {
  // El grupo incluye el `)` del último par: la lista termina en `'…'));`.
  const bloques = [...sql.matchAll(/\(p\.tablename,\s*p\.policyname\)\s+not\s+in\s*\(([\s\S]*?\))\s*\)\s*;/gi)];
  expect(bloques).toHaveLength(1);
  return [...bloques[0][1].matchAll(/\(\s*'([^']+)'\s*,\s*'([^']+)'\s*\)/g)]
    .map((m) => `${m[1]}.${m[2]}`)
    .sort();
}

describe("cerrar-politicas-abiertas.sql ↔ pestañas Configuración y SEO", () => {
  // Quien ve cualquiera de las dos pestañas debe poder guardar (las dos
  // escriben la misma fila), y nadie más.
  const conAcceso = ROLES_PANEL.filter((r) => puedeVer(r, "config") || puedeVer(r, "seo"))
    .slice()
    .sort();

  it.each(["site_settings_insert_panel", "site_settings_update_panel"])(
    "%s deja escribir exactamente a los roles con acceso a esas pestañas",
    (nombre) => {
      expect([...rolesDePolitica(CERRAR, "site_settings", nombre)].sort()).toEqual(conAcceso);
    },
  );

  it("la escritura es sólo para cuentas con sesión (to authenticated)", () => {
    for (const nombre of ["site_settings_insert_panel", "site_settings_update_panel"]) {
      expect(definicion(CERRAR, "site_settings", nombre)).toMatch(/\bto\s+authenticated\b/i);
    }
  });

  it("nunca da permiso de escribir site_settings sin sesión (anon o public)", () => {
    const grants = [...CERRAR.matchAll(/grant\s+([^;]*?)\s+on\s+(?:table\s+)?([^;]*?)\s+to\s+([^;]*);/gi)]
      .filter((m) => /\bsite_settings\b/i.test(m[2]));
    expect(grants.length).toBeGreaterThan(0);
    for (const [, permisos, , roles] of grants) {
      if (/\b(anon|public)\b/i.test(roles)) {
        expect(permisos.trim().toLowerCase()).toBe("select");
      }
    }
    // Y el revoke de todo va antes de esos grants.
    const revoke = CERRAR.search(/revoke\s+all\s+on\s+public\.site_settings\s+from\s+public,\s*anon,\s*authenticated\s*;/i);
    const primerGrant = CERRAR.search(/grant\s+[^;]*\s+on\s+public\.site_settings\b/i);
    expect(revoke).toBeGreaterThan(-1);
    expect(revoke).toBeLessThan(primerGrant);
  });

  it("el bucle de borrado conserva justo las políticas que el script crea", () => {
    expect(politicasQueConserva(CERRAR, "site_settings")).toEqual(
      politicasCreadas(CERRAR, "site_settings"),
    );
  });
});

describe("cerrar-politicas-abiertas.sql ↔ pestaña Peticiones", () => {
  const conAcceso = ROLES_PANEL.filter((r) => puedeVer(r, "peticiones")).slice().sort();

  it.each(["peticiones_lectura_rol", "peticiones_update_rol"])(
    "%s deja leer y marcar exactamente a los roles con acceso a la pestaña",
    (nombre) => {
      expect([...rolesDePolitica(CERRAR, "peticiones_oracion", nombre)].sort()).toEqual(conAcceso);
    },
  );

  it("deja en pie sólo las tres políticas oficiales, y las crea todas", () => {
    expect(politicasQueConserva(CERRAR, "peticiones_oracion")).toEqual(PETICIONES_OFICIALES);
    expect(politicasCreadas(CERRAR, "peticiones_oracion")).toEqual(PETICIONES_OFICIALES);
  });

  it.each(PETICIONES_OFICIALES)(
    "%s queda igual que en security-hardening-rls.sql (volver a correr uno no cambia al otro)",
    (nombre) => {
      expect(normalizada(CERRAR, "peticiones_oracion", nombre)).toBe(
        normalizada(HARDENING, "peticiones_oracion", nombre),
      );
    },
  );

  it("peticiones-contacto.sql crea el envío público con la misma definición", () => {
    expect(normalizada(CONTACTO, "peticiones_oracion", "peticiones_insert_publico")).toBe(
      normalizada(CERRAR, "peticiones_oracion", "peticiones_insert_publico"),
    );
  });

  it("nadie puede borrar peticiones: no hay política de DELETE ni de ALL", () => {
    for (const nombre of PETICIONES_OFICIALES) {
      expect(definicion(CERRAR, "peticiones_oracion", nombre)).not.toMatch(/\bfor\s+(delete|all)\b/i);
    }
  });
});

describe("cerrar-politicas-abiertas.sql ↔ fila 16 de reparacion-2026-12.sql", () => {
  it("la prueba 6 y la fila 16 esperan las mismas políticas abiertas", () => {
    expect(politicasEsperadas(CERRAR)).toEqual(politicasEsperadas(REPARACION));
  });

  it("cada lectura pública que crea el script está en esa lista", () => {
    const esperadas = politicasEsperadas(REPARACION);
    const publicas = [
      ...CERRAR.matchAll(/create policy "([^"]+)" on public\.(\w+)\s+for select using \(true\)/gi),
    ].map((m) => `${m[2]}.${m[1]}`);
    expect(publicas).toContain("site_settings.site_settings_select_publico");
    for (const p of publicas) expect(esperadas).toContain(p);
  });
});
