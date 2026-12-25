import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { inspect } from "node:util";

/*
 * "Quiero visitar" (/api/visita): el chequeo anti-bot de tiempo descartaba en
 * silencio envíos reales (reloj del navegador adelantado, o el formulario
 * abierto más de 2 h) mientras la persona veía "¡Nos vemos pronto!". Ahora
 * manda `dt`, medido con el reloj del propio navegador.
 */

type ErrorBd = { code: string; message: string; details?: string | null };

/** Respuesta del insert, en orden: un error de la BD (o null) o algo que se lanza. */
type Respuesta = { error: ErrorBd | null } | { lanzar: unknown };

const { inserts, respuestas } = vi.hoisted(() => ({
  inserts: [] as { tabla: string; fila: Record<string, unknown> }[],
  // Sin más en la cola, el insert sale bien.
  respuestas: [] as Respuesta[],
}));

vi.mock("@/src/utils/supabase-public", () => ({
  createPublicClient: () => ({
    from: (tabla: string) => ({
      insert: async (fila: Record<string, unknown>) => {
        inserts.push({ tabla, fila });
        const r = respuestas.shift() ?? { error: null };
        if ("lanzar" in r) throw r.lanzar;
        return r;
      },
    }),
  }),
}));

import { POST } from "@/app/api/visita/route";

const HORA = 60 * 60 * 1000;

let ipN = 0;
function req(body: object, ip?: string) {
  ipN += 1;
  return new Request("https://www.ccmieles.cl/api/visita", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // Una IP distinta por envío, para no chocar con el rate-limit.
      "x-real-ip": ip ?? `10.1.${Math.floor(ipN / 250)}.${ipN % 250}`,
    },
    body: JSON.stringify(body),
  });
}

const DATOS = {
  nombre: "Ana",
  telefono: "+56 9 1234 5678",
  cuando: "proximo-domingo",
  mensaje: "",
  website: "",
};

const avisos = () => vi.mocked(console.warn);
const errores = () => vi.mocked(console.error);

/** Todo lo que la ruta escribió con console.error, como texto. */
const logs = () => inspect(errores().mock.calls, { depth: 5 });

beforeEach(() => {
  inserts.length = 0;
  respuestas.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("/api/visita · tiempo de llenado (dt, reloj del navegador)", () => {
  it("descarta en silencio lo enviado en menos de 3 s", async () => {
    const r = await POST(req({ ...DATOS, t: Date.now() - 10_000, dt: 1000 }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(inserts).toHaveLength(0);
    // Queda un aviso en los logs, sin ningún dato de la persona.
    expect(avisos().mock.calls).toEqual([["[visita] descarte por tiempo"]]);
  });

  it("guarda un formulario que estuvo abierto 4 horas", async () => {
    const r = await POST(req({ ...DATOS, t: Date.now() - 4 * HORA, dt: 4 * HORA }));
    expect(await r.json()).toEqual({ ok: true });
    expect(inserts).toEqual([
      {
        tabla: "visitas_contacto",
        fila: {
          nombre: "Ana",
          telefono: "+56 9 1234 5678",
          cuando: "proximo-domingo",
          mensaje: null,
          atendido: false,
        },
      },
    ]);
  });

  it("guarda aunque el reloj del navegador esté adelantado", async () => {
    await POST(req({ ...DATOS, t: Date.now() + 10 * 60_000, dt: 8000 }));
    expect(inserts).toHaveLength(1);
    expect(avisos()).not.toHaveBeenCalled();
  });
});

describe("/api/visita · formularios antiguos en caché (sin dt)", () => {
  it("guarda si pasaron entre 3 s y 2 h desde t", async () => {
    const r = await POST(req({ ...DATOS, t: Date.now() - 10_000 }));
    expect(await r.json()).toEqual({ ok: true });
    expect(inserts).toHaveLength(1);
  });

  it("descarta en silencio con menos de 3 s, más de 2 h o sin t", async () => {
    for (const t of [Date.now() - 1000, Date.now() - 3 * HORA, undefined]) {
      const r = await POST(req({ ...DATOS, t }));
      expect(await r.json()).toEqual({ ok: true });
    }
    expect(inserts).toHaveLength(0);
    expect(avisos()).toHaveBeenCalledTimes(3);
    expect(avisos().mock.calls.every((c) => c.length === 1 && c[0] === "[visita] descarte por tiempo")).toBe(true);
  });

  it("un dt que no es un número vuelve a la regla de t", async () => {
    await POST(req({ ...DATOS, t: Date.now() - 1000, dt: "50000" }));
    await POST(req({ ...DATOS, t: Date.now() - 1000, dt: null }));
    expect(inserts).toHaveLength(0);
    await POST(req({ ...DATOS, t: Date.now() - 10_000, dt: "50000" }));
    expect(inserts).toHaveLength(1);
  });
});

describe("/api/visita · topes de largo", () => {
  it("acota cada campo sin cortar un emoji por la mitad", async () => {
    const emoji = String.fromCodePoint(0x1f64f);
    await POST(
      req({
        ...DATOS,
        dt: 5000,
        nombre: "N".repeat(79) + emoji,
        telefono: "9".repeat(30),
        mensaje: "m".repeat(499) + emoji + " gracias",
      }),
    );
    expect(inserts[0].fila).toMatchObject({
      nombre: "N".repeat(79),
      telefono: "9".repeat(20),
      mensaje: "m".repeat(499),
    });
  });
});

describe("/api/visita · rate-limit por IP", () => {
  it("acepta 3 envíos por minuto desde la misma IP", async () => {
    const estados: number[] = [];
    for (let i = 0; i < 4; i++) {
      estados.push((await POST(req({ ...DATOS, dt: 5000 }, "198.51.100.9"))).status);
    }
    expect(estados).toEqual([200, 200, 200, 429]);
    expect(inserts).toHaveLength(3);
  });
});

describe("/api/visita · qué se loguea de un insert fallido", () => {
  // Datos que la persona escribe: nunca deben llegar a los logs de Vercel.
  const PERSONA = {
    ...DATOS,
    nombre: "Josefina Ugarte",
    telefono: "+56 9 8765 4321",
    mensaje: "Vengo con mi mamá, que está enferma",
    dt: 5000,
  };

  /** Nada de lo que escribió la persona (en cualquier formato) llegó a los logs. */
  function expectLogsSinDatos() {
    expect(errores()).toHaveBeenCalled();
    const texto = logs();
    for (const dato of [
      PERSONA.nombre,
      "Josefina",
      PERSONA.telefono,
      "8765",
      PERSONA.mensaje,
      "enferma",
      "Failing row",
    ]) {
      expect(texto, `el log incluye «${dato}»`).not.toContain(dato);
    }
  }

  // Mensajes de Postgres que copian el valor rechazado.
  const MENSAJES_CON_VALOR: ErrorBd[] = [
    { code: "22P02", message: `invalid input syntax for type bigint: "${PERSONA.telefono}"` },
    { code: "22003", message: `value "${PERSONA.telefono}" is out of range for type integer` },
    { code: "P0001", message: `visita rechazada: ${PERSONA.nombre} (${PERSONA.mensaje})` },
  ];

  it.each(MENSAJES_CON_VALOR)(
    "un $code (su mensaje copia el valor rechazado): sólo el código",
    async (error) => {
      respuestas.push({ error });
      const r = await POST(req(PERSONA));
      expect(r.status).toBe(502);
      expect(await r.json()).toEqual({ error: "insert-failed" });
      expect(errores()).toHaveBeenCalledTimes(1);
      expect(errores()).toHaveBeenCalledWith("[visita] insert:", error.code);
      expectLogsSinDatos();
    },
  );

  it("un CHECK rechazado: el código y la regla, nunca el details con la fila", async () => {
    const error = {
      code: "23514",
      message:
        'new row for relation "visitas_contacto" violates check constraint "visitas_contacto_largos"',
      details: `Failing row contains (1, ${PERSONA.nombre}, ${PERSONA.telefono}, ${PERSONA.mensaje}).`,
    };
    respuestas.push({ error });
    expect((await POST(req(PERSONA))).status).toBe(502);
    expect(errores()).toHaveBeenCalledWith("[visita] insert:", "23514", error.message);
    expectLogsSinDatos();
  });

  it("un error sin código: lo dice, sin el mensaje", async () => {
    respuestas.push({ error: { code: "", message: `algo raro con ${PERSONA.nombre}` } });
    expect((await POST(req(PERSONA))).status).toBe(502);
    expect(errores()).toHaveBeenCalledWith("[visita] insert:", "sin-codigo");
    expectLogsSinDatos();
  });

  it("si se lanza algo que no es un Error: «error desconocido», nunca el valor", async () => {
    respuestas.push({ lanzar: { fila: PERSONA } });
    expect((await POST(req(PERSONA))).status).toBe(502);
    expect(errores()).toHaveBeenCalledWith("[visita] inesperado:", "error desconocido");
    expectLogsSinDatos();
  });

  it("si se lanza un Error: sólo su mensaje", async () => {
    respuestas.push({ lanzar: new Error("fetch failed") });
    expect((await POST(req(PERSONA))).status).toBe(502);
    expect(errores()).toHaveBeenCalledWith("[visita] inesperado:", "fetch failed");
  });
});

describe("/api/visita · «cuándo» fuera de la lista", () => {
  it.each(["__proto__", "constructor", "manana", "PROXIMO-DOMINGO", "proximo-domingo, cualquier-dia"])(
    "con cuando = %j responde 400 cuando-invalido sin guardar",
    async (cuando) => {
      const r = await POST(req({ ...DATOS, dt: 5000, cuando }));
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ error: "cuando-invalido" });
      expect(inserts).toHaveLength(0);
    },
  );

  it("sin cuando (o sólo espacios) guarda null", async () => {
    await POST(req({ ...DATOS, dt: 5000, cuando: "" }));
    await POST(req({ ...DATOS, dt: 5000, cuando: "   " }));
    expect(inserts.map((i) => i.fila.cuando)).toEqual([null, null]);
  });
});

/*
 * La ruta guarda con la llave pública (anon), que sólo puede enviar las
 * columnas del `grant insert (…)` de reparacion-2026-12.sql, y la política
 * visitas_insert_publico sólo acepta los «cuándo» de su lista. Si la ruta
 * cambia y el script no, cada envío falla con 42501.
 */
describe("/api/visita ↔ reparacion-2026-12.sql (permisos y política)", () => {
  const leer = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");
  /** El script sin comentarios, `--` y de bloque (que también nombran grants y valores). */
  const sql = () =>
    leer("supabase/reparacion-2026-12.sql")
      .replace(/--.*$/gm, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");

  /** Columnas de cada `grant insert (…) on … to …` que nombra la tabla y el rol. */
  function columnasConcedidas(tabla: string, rol: string): string[] {
    const cols = new Set<string>();
    const grant = /grant\s+insert\s*\(([^)]*)\)\s*on\s+(?:table\s+)?([^;]*?)\s+to\s+([^;]*);/gi;
    for (const m of sql().matchAll(grant)) {
      const tablas = m[2].split(",").map((t) => t.trim().toLowerCase().replace(/^public\./, ""));
      const roles = m[3].split(",").map((r) => r.trim().toLowerCase());
      if (!tablas.includes(tabla) || !roles.includes(rol)) continue;
      for (const c of m[1].split(",")) cols.add(c.trim().toLowerCase());
    }
    return [...cols].sort();
  }

  /**
   * Cada `grant … on … to …` (o `revoke … on … from …`) que alcanza la tabla,
   * también con `on all tables in schema public`. Sus privilegios van en
   * minúsculas y cada lista de columnas queda como «(cols)»: `insert (cols)`.
   */
  function permisosSobre(script: string, verbo: "grant" | "revoke", tabla: string) {
    const sentencia = new RegExp(
      `\\b${verbo}\\s+([^;]*?)\\s+on\\s+(?:table\\s+)?([^;]*?)\\s+${verbo === "grant" ? "to" : "from"}\\s+[^;]*;`,
      "gi",
    );
    return [...script.matchAll(sentencia)]
      .filter((m) => {
        const destino = m[2].trim().toLowerCase();
        const esquemas = destino.match(/^all\s+tables\s+in\s+schema\s+([\s\S]+)$/);
        if (esquemas) return esquemas[1].split(",").map((e) => e.trim()).includes("public");
        return destino.split(",").map((t) => t.trim().replace(/^public\./, "")).includes(tabla);
      })
      .map((m) => ({
        texto: m[0],
        posicion: m.index!,
        privilegios: m[1]
          .replace(/\s*\([^)]*\)/g, " (cols)")
          .split(",")
          .map((p) => p.trim().toLowerCase().replace(/\s+/g, " ")),
      }));
  }

  /**
   * Los `grant` que devuelven el INSERT de toda la tabla (`grant insert on …`,
   * `grant insert, select on …`, `grant all …`): deshacen el revoke, y anon
   * vuelve a poder elegir el `id` o la fecha.
   */
  function grantsDeTablaEntera(script: string, tabla: string): string[] {
    return permisosSobre(script, "grant", tabla)
      .filter((g) => g.privilegios.some((p) => p === "insert" || /^all\b/.test(p)))
      .map((g) => g.texto);
  }

  /**
   * Si un `revoke` que quita INSERT de la tabla (`revoke insert …`, `revoke all
   * …`, o el de una columna) va después de un `grant insert (…)` de sus
   * columnas: les quita el permiso, y cada envío falla con 42501.
   */
  function revokeDespuesDelGrant(script: string, tabla: string): boolean {
    const grants = permisosSobre(script, "grant", tabla).filter((g) =>
      g.privilegios.includes("insert (cols)"),
    );
    const revokes = permisosSobre(script, "revoke", tabla).filter((r) =>
      r.privilegios.some((p) => /^(insert|all)\b/.test(p)),
    );
    return revokes.some((r) => grants.some((g) => r.posicion > g.posicion));
  }

  /** Los valores de `cuando in (…)` en la política visitas_insert_publico. */
  function cuandoDeLaPolitica(): string[] {
    const politica = sql().match(/create\s+policy\s+"visitas_insert_publico"[\s\S]*?;/i);
    expect(politica, "no se encontró la política visitas_insert_publico").not.toBeNull();
    const lista = politica![0].match(/cuando\s+in\s*\(([^)]*)\)/i);
    expect(lista, "la política no limita cuando").not.toBeNull();
    return [...lista![1].matchAll(/'([^']*)'/g)].map((m) => m[1]).sort();
  }

  /** CUANDO_VALIDOS de la ruta (no se exporta: se lee del código). */
  function cuandoDeLaRuta(): string[] {
    const m = leer("app/api/visita/route.ts").match(/const\s+CUANDO_VALIDOS\s*=\s*\[([\s\S]*?)\]/);
    expect(m, "no se encontró CUANDO_VALIDOS en la ruta").not.toBeNull();
    return [...m![1].matchAll(/"([^"]*)"/g)].map((x) => x[1]).sort();
  }

  it("anon puede enviar exactamente las columnas que inserta la ruta (ni una de más)", async () => {
    await POST(req({ ...DATOS, dt: 5000, mensaje: "Vamos en familia" }));
    expect(inserts).toHaveLength(1);
    expect(inserts[0].tabla).toBe("visitas_contacto");
    // Con todos los campos llenos, cada clave posible está en la fila.
    expect(Object.values(inserts[0].fila)).not.toContain(null);
    const enviadas = Object.keys(inserts[0].fila).sort();
    const concedidas = columnasConcedidas("visitas_contacto", "anon");
    for (const clave of enviadas) {
      expect(concedidas, `visitas_contacto.${clave} no está en el grant insert (…) para anon`).toContain(clave);
    }
    // Una columna de más (id, created_at) deja elegir el id o la fecha.
    expect(concedidas).toEqual(enviadas);
  });

  it("el permiso de INSERT de la tabla se quita y no se vuelve a dar entero", () => {
    const s = sql();
    expect(s).toMatch(
      /revoke\s+insert\s+on\s+public\.visitas_contacto\s+from\s+public\s*,\s*anon\s*,\s*authenticated\s*;/i,
    );
    expect(
      grantsDeTablaEntera(s, "visitas_contacto"),
      "visitas_contacto: un grant de toda la tabla deshace el de columnas",
    ).toEqual([]);
    expect(
      revokeDespuesDelGrant(s, "visitas_contacto"),
      "visitas_contacto: un revoke posterior quita los permisos por columna",
    ).toBe(false);
  });

  // La fila 17 repite a mano las columnas del grant: si una columna nueva va
  // al grant y no a su lista, la fila sale ❌ aunque todo funcione.
  it("la fila 17 del diagnóstico permite las mismas columnas que el grant", () => {
    const s = sql();
    const inicio = s.indexOf("prueba := '17.");
    const fin = s.indexOf("prueba := '18.");
    expect(inicio, "no se encontró la fila 17 del diagnóstico").toBeGreaterThan(-1);
    expect(fin, "no se encontró la fila 18 del diagnóstico").toBeGreaterThan(inicio);
    const lista = s.slice(inicio, fin).match(/attname\s+not\s+in\s*\(([^)]*)\)/i);
    expect(lista, "la fila 17 no tiene su lista de columnas (attname not in …)").not.toBeNull();
    const permitidas = [...lista![1].matchAll(/'([^']*)'/g)].map((m) => m[1]).sort();
    expect(permitidas).toEqual(columnasConcedidas("visitas_contacto", "anon"));
  });

  it("la política acepta los mismos «cuándo» que la ruta", () => {
    const ruta = cuandoDeLaRuta();
    expect(ruta.length).toBeGreaterThan(0);
    expect(cuandoDeLaPolitica()).toEqual(ruta);
  });

  it("la ruta guarda cada «cuándo» de la política", async () => {
    const politica = cuandoDeLaPolitica();
    for (const cuando of politica) {
      const r = await POST(req({ ...DATOS, dt: 5000, cuando }));
      expect(r.status, cuando).toBe(200);
    }
    expect(inserts.map((i) => i.fila.cuando)).toEqual(politica);
  });
});
