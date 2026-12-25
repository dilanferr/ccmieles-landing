import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { ROLES_PANEL, puedeVer } from "@/app/(admin)/admin/_components/permisos-panel";

/*
 * supabase/cerrar-politicas-abiertas.sql cierra la escritura de
 * site_settings (la configuración del sitio) y deja sólo las políticas
 * oficiales en peticiones_oracion, eventos, noticias, clasificados y
 * perfiles. Estos tests lo mantienen alineado con el panel, con
 * security-hardening-rls.sql, con rbac-roles.sql y con el diagnóstico de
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
const RBAC = sinComentarios(leer("rbac-roles.sql"));

const PETICIONES_OFICIALES = [
  "peticiones_insert_publico",
  "peticiones_lectura_rol",
  "peticiones_update_rol",
];

/** Lo que muestra el sitio público, con la pestaña del panel que lo edita. */
const CONTENIDO_PUBLICO = [
  { tabla: "eventos", pestana: "eventos" },
  { tabla: "noticias", pestana: "noticias" },
  { tabla: "clasificados", pestana: "clasificados" },
] as const;

const PERFILES_OFICIALES = ["perfiles_admin_all", "perfiles_self_read"];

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

describe("cerrar-politicas-abiertas.sql ↔ pestañas Eventos y Cultos, Noticias / Blog y Comunidad", () => {
  it.each(CONTENIDO_PUBLICO)(
    "$tabla: crean, editan y borran exactamente los roles con acceso a la pestaña",
    ({ tabla, pestana }) => {
      const conAcceso = ROLES_PANEL.filter((r) => puedeVer(r, pestana)).slice().sort();
      expect([...rolesDePolitica(CERRAR, tabla, `${tabla}_escritura_rol`)].sort()).toEqual(
        conAcceso,
      );
    },
  );

  it.each(CONTENIDO_PUBLICO)(
    "$tabla: deja en pie sólo sus dos políticas oficiales, y las crea",
    ({ tabla }) => {
      const oficiales = [`${tabla}_escritura_rol`, `${tabla}_select_publico`];
      expect(politicasQueConserva(CERRAR, tabla)).toEqual(oficiales);
      expect(politicasCreadas(CERRAR, tabla)).toEqual(oficiales);
    },
  );

  it.each(
    CONTENIDO_PUBLICO.flatMap(({ tabla }) =>
      [`${tabla}_select_publico`, `${tabla}_escritura_rol`].map((nombre) => ({ tabla, nombre })),
    ),
  )("$tabla.$nombre queda igual que en security-hardening-rls.sql", ({ tabla, nombre }) => {
    expect(normalizada(CERRAR, tabla, nombre)).toBe(normalizada(HARDENING, tabla, nombre));
  });

  it.each(CONTENIDO_PUBLICO)("$tabla: escribir pide sesión (to authenticated)", ({ tabla }) => {
    expect(definicion(CERRAR, tabla, `${tabla}_escritura_rol`)).toMatch(
      /\bfor\s+all\s+to\s+authenticated\b/i,
    );
  });
});

describe("cerrar-politicas-abiertas.sql ↔ perfiles (rbac-roles.sql)", () => {
  it("deja en pie sólo las dos políticas de rbac-roles.sql, y las crea", () => {
    expect(politicasQueConserva(CERRAR, "perfiles")).toEqual(PERFILES_OFICIALES);
    expect(politicasCreadas(CERRAR, "perfiles")).toEqual(PERFILES_OFICIALES);
  });

  it.each(PERFILES_OFICIALES)("%s queda igual que en rbac-roles.sql", (nombre) => {
    expect(normalizada(CERRAR, "perfiles", nombre)).toBe(normalizada(RBAC, "perfiles", nombre));
  });

  it("sólo los roles de Usuarios y Roles cambian perfiles", () => {
    const conAcceso = ROLES_PANEL.filter((r) => puedeVer(r, "usuarios")).slice().sort();
    expect([...rolesDePolitica(CERRAR, "perfiles", "perfiles_admin_all")].sort()).toEqual(
      conAcceso,
    );
  });

  it("nadie edita su propio perfil: la política por dueño es sólo de lectura", () => {
    expect(definicion(CERRAR, "perfiles", "perfiles_self_read")).toMatch(
      /\bfor\s+select\s+to\s+authenticated\s+using\s*\(\s*id\s*=\s*auth\.uid\(\)\s*\)/i,
    );
  });
});

describe("diagnóstico de cerrar-politicas-abiertas.sql", () => {
  it("las filas van numeradas de corrido, sin repetir ni saltar", () => {
    const numeros = [...CERRAR.matchAll(/prueba\s*:=\s*'(\d+)\./g)].map((m) => Number(m[1]));
    expect(numeros.length).toBeGreaterThan(0);
    expect(numeros).toEqual(numeros.map((_, i) => i + 1));
  });

  it("ningún bucle de borrado toca las políticas de los roles internos de Supabase", () => {
    // Un hook de Auth puede necesitar una política para supabase_auth_admin:
    // si se borrara, nadie podría iniciar sesión.
    const bucles = [
      ...CERRAR.matchAll(
        /and policyname not in \([^)]*\)\s*(and not \(roles <@ array\[[^\]]*\]::name\[\]\))?/gi,
      ),
    ];
    expect(bucles.length).toBeGreaterThan(0);
    for (const [, exclusion] of bucles) {
      expect(exclusion, "un bucle de borrado no excluye los roles internos").toBeTruthy();
      for (const rol of ["supabase_auth_admin", "supabase_storage_admin", "service_role"]) {
        expect(exclusion).toContain(`'${rol}'`);
      }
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
