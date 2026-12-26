import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { ACTIVIDADES } from "@/app/(admin)/admin/registro-tratamiento/actividades";

/*
 * supabase/retencion-peticiones-visitas.sql programa en pg_cron el borrado
 * automático que decidió la iglesia el 25-dic-2026: las peticiones de
 * oración a los 2 años y las solicitudes «Quiero visitar» a los 12 meses.
 * Estos tests mantienen alineadas las tareas que programa (paso 2) con lo
 * que revisa su diagnóstico, y con las tareas de la analítica que programa
 * reparacion-2026-12.sql.
 */

const leer = (archivo: string) =>
  readFileSync(path.join(process.cwd(), "supabase", archivo), "utf8");

/** El script sin comentarios `--` ni de bloque. */
const sinComentarios = (sql: string) =>
  sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

const TEXTO = leer("retencion-peticiones-visitas.sql");
const RETENCION = sinComentarios(TEXTO);
const REPARACION = sinComentarios(leer("reparacion-2026-12.sql"));

/** Lo decidido el 25-dic-2026: cambiarlo exige cambiar también el RAT. */
const DECIDIDO = [
  { tarea: "retencion-peticiones", tabla: "peticiones_oracion", plazo: "2 years", horario: "21 4 * * *" },
  { tarea: "retencion-visitas", tabla: "visitas_contacto", plazo: "12 months", horario: "23 4 * * *" },
];

const comandoEsperado = (tabla: string, plazo: string) =>
  `delete from public.${tabla} where created_at < now() - interval '${plazo}'`;

/** Las tareas del paso 2: (nombre, tabla, horario, $job$comando$job$). */
function tareasProgramadas() {
  const re = /\('(retencion-[a-z-]+)',\s*'([a-z_]+)',\s*'([^']+)',\s*\$job\$([\s\S]*?)\$job\$\)/g;
  return [...RETENCION.matchAll(re)].map((m) => ({
    tarea: m[1],
    tabla: m[2],
    horario: m[3],
    comando: m[4],
  }));
}

/** Las constantes `c_x constant text[] := array[...]` del diagnóstico. */
function constantesDiagnostico(): Record<string, string[]> {
  const re = /\bc_(\w+)\s+constant\s+text\[\]\s*:=\s*array\[([^\]]*)\]/g;
  return Object.fromEntries(
    [...RETENCION.matchAll(re)].map((m) => [
      m[1],
      m[2].split(",").map((v) => v.trim().replace(/^'|'$/g, "")),
    ]),
  );
}

describe("retencion-peticiones-visitas.sql: tareas programadas", () => {
  it("programa exactamente las dos tareas decididas, con su tabla, plazo y horario", () => {
    expect(tareasProgramadas()).toEqual(
      DECIDIDO.map((d) => ({
        tarea: d.tarea,
        tabla: d.tabla,
        horario: d.horario,
        comando: comandoEsperado(d.tabla, d.plazo),
      })),
    );
  });

  it("el diagnóstico espera lo mismo que programa el paso 2", () => {
    const c = constantesDiagnostico();
    expect(c.tarea).toEqual(DECIDIDO.map((d) => d.tarea));
    expect(c.tabla).toEqual(DECIDIDO.map((d) => d.tabla));
    expect(c.plazo).toEqual(DECIDIDO.map((d) => d.plazo));
    expect(c.horario).toEqual(DECIDIDO.map((d) => d.horario));
  });

  it("las horas y plazos que muestra el diagnóstico corresponden a los programados", () => {
    const c = constantesDiagnostico();
    const hora = (cron: string) => {
      const [min, h] = cron.split(" ");
      return `${h.padStart(2, "0")}:${min.padStart(2, "0")}`;
    };
    expect(c.hora).toEqual(c.horario.map(hora));
    const enTexto: Record<string, string> = { "2 years": "2 años", "12 months": "12 meses" };
    expect(c.en_texto).toEqual(c.plazo.map((p) => enTexto[p]));
  });

  it("no choca con las tareas de la analítica de reparacion-2026-12.sql", () => {
    const analitica = [...REPARACION.matchAll(/cron\.schedule\('([^']+)',\s*'([^']+)'/g)].map(
      (m) => ({ tarea: m[1], horario: m[2] }),
    );
    expect(analitica.map((a) => a.tarea)).toEqual(["retencion-page-views", "retencion-page-events"]);
    for (const d of DECIDIDO) {
      expect(analitica.map((a) => a.tarea)).not.toContain(d.tarea);
      expect(analitica.map((a) => a.horario)).not.toContain(d.horario);
    }
  });

  it("el encabezado dice cómo detener cada tarea", () => {
    for (const d of DECIDIDO) {
      expect(TEXTO).toContain(`select cron.unschedule('${d.tarea}');`);
    }
  });
});

describe("lo que se promete coincide con lo que se programa", () => {
  const POLITICA = readFileSync(
    path.join(process.cwd(), "app", "(publica)", "politica-de-privacidad", "page.tsx"),
    "utf8",
  ).replace(/\s+/g, " ");
  const retencion = (id: string) => {
    const a = ACTIVIDADES.find((x) => x.id === id);
    expect(a, `falta ${id} en el RAT`).toBeDefined();
    return a!.retencion;
  };

  it("el RAT dice que las peticiones (AT-02) se borran solas a los 2 años", () => {
    const texto = retencion("AT-02");
    expect(texto).toMatch(/Eliminación automática a los 2 años/);
    expect(texto).not.toMatch(/Hoy la eliminación es manual/);
  });

  it("el RAT dice que las solicitudes de visita (AT-09) se borran solas a los 12 meses", () => {
    const texto = retencion("AT-09");
    expect(texto).toMatch(/como máximo 12 meses desde la solicitud: pasado ese plazo se elimina automáticamente/);
    expect(texto).not.toMatch(/Hoy la eliminación es manual/);
  });

  it("la Política de Privacidad dice los mismos plazos", () => {
    expect(POLITICA).toContain("se borra automáticamente de nuestra base de datos a los 2 años de recibida");
    expect(POLITICA).toContain("Cada solicitud se borra automáticamente a los 12 meses.");
  });
});

describe("retencion-peticiones-visitas.sql: diagnóstico", () => {
  it("numera sus filas de corrido", () => {
    const numeros = [...RETENCION.matchAll(/prueba := '(\d+)\. /g)].map((m) => Number(m[1]));
    expect(numeros).toEqual(numeros.map((_, i) => i + 1));
    expect(numeros.length).toBeGreaterThan(0);
  });

  it("el borrado de prueba siempre se deshace", () => {
    const prueba = RETENCION.match(
      /create function pg_temp\.borrado_de_prueba[\s\S]*?\$\$([\s\S]*?)\$\$;/,
    );
    expect(prueba).not.toBeNull();
    const cuerpo = prueba![1];
    // Ejecuta, cuenta y lanza una excepción dentro del mismo bloque: lo que
    // borró se revierte siempre, haya funcionado o no.
    expect(cuerpo).toMatch(
      /begin\s+set constraints all immediate;\s+execute p_sql;\s+get diagnostics filas = row_count;\s+raise exception 'AUTOTEST_DESHACER';\s+exception when others then/,
    );
  });
});
