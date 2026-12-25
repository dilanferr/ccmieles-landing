import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { inspect } from "node:util";
import type { DatosAviso, ResultadoAviso } from "@/app/api/peticion/aviso";

/*
 * /api/peticion: contacto opcional y consentido (Ley 19.628 rige hoy; su
 * reforma (Ley 21.719) rige desde el 15-10-2027 (Ley 21.855)), aviso por correo
 * al equipo pastoral sólo de peticiones guardadas, y tolerancia a una
 * producción que aún no tiene las columnas de contacto (falta correr
 * supabase/peticiones-contacto.sql).
 *
 * El chequeo anti-bot de tiempo usaba `t` (hora del navegador) contra el reloj
 * del servidor: con un reloj desfasado o el formulario abierto más de 2 h,
 * descartaba en silencio peticiones reales mientras la persona veía "Tu
 * petición fue recibida". Ahora el formulario manda `dt`, medido en el propio
 * navegador.
 */

type ErrorBd = { code: string; message: string; details?: string | null };

/** Respuesta del insert, en orden: un error de la BD (o null) o algo que se lanza. */
type Respuesta = { error: ErrorBd | null } | Error | { lanzar: unknown };

const h = vi.hoisted(() => {
  const tareas: (() => unknown)[] = [];
  return {
    inserts: [] as { tabla: string; fila: Record<string, unknown> }[],
    // Respuestas del insert, en orden. Sin más en la cola, el insert sale bien.
    respuestas: [] as Respuesta[],
    // Lo que la ruta deja para después de responder (after).
    tareas,
    after: vi.fn<(tarea: unknown) => void>((tarea) => {
      tareas.push(typeof tarea === "function" ? (tarea as () => unknown) : () => tarea);
    }),
    enviarAviso: vi.fn<(d: DatosAviso) => Promise<ResultadoAviso>>(async () => "enviado"),
  };
});

vi.mock("@/src/utils/supabase-public", () => ({
  createPublicClient: () => ({
    from: (tabla: string) => ({
      insert: async (fila: Record<string, unknown>) => {
        h.inserts.push({ tabla, fila });
        const r = h.respuestas.shift() ?? { error: null };
        if (r instanceof Error) throw r;
        if ("lanzar" in r) throw r.lanzar;
        return r;
      },
    }),
  }),
}));

// El after() real exige el contexto de una petición de Next: aquí sólo guarda
// la tarea y cada prueba decide cuándo correrla. NextResponse es el real.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: h.after,
}));

vi.mock("@/app/api/peticion/aviso", () => ({
  enviarAvisoPeticion: h.enviarAviso,
}));

import { POST } from "@/app/api/peticion/route";
import { SIN_CONTACTO } from "@/app/(admin)/admin/_components/peticion-contacto";

const TABLA = "peticiones_oracion";

const PETICION = {
  nombre: "María José",
  apellido: "Fuentealba",
  motivo: "Sanidad",
  descripcion: "Por la salud de mi mamá, que sigue hospitalizada en Viña.",
};

/** Lo que se guarda sin contacto: sólo columnas que producción ya tiene. */
const BASE = { ...PETICION, leido: false };

const CONTACTO = {
  contactar: true,
  telefono: "9 8765 4321",
  correo: "  Maria.Jose@Ejemplo.CL ",
};

const FILA_CON_CONTACTO = {
  ...BASE,
  acepta_contacto: true,
  telefono: "56987654321",
  correo: "maria.jose@ejemplo.cl",
};

const CONTACTO_GUARDADO = {
  acepta: true,
  telefono: "56987654321",
  correo: "maria.jose@ejemplo.cl",
};

const RLS = {
  error: {
    code: "42501",
    message: 'new row violates row-level security policy for table "peticiones_oracion"',
  },
};

/**
 * Un CHECK rechazado: el mensaje sólo nombra la regla, pero `details` trae la
 * fila completa, con la petición y el contacto.
 */
const CHECK_CON_FILA = {
  error: {
    code: "23514",
    message:
      'new row for relation "peticiones_oracion" violates check constraint "peticiones_telefono_formato"',
    details: `Failing row contains (17, ${PETICION.nombre}, ${PETICION.apellido}, ${PETICION.motivo}, ${PETICION.descripcion}, f, t, 56987654321, maria.jose@ejemplo.cl).`,
  },
};

/** Errores cuyo mensaje copia el valor rechazado (p. ej. con columnas de otro tipo en producción). */
const MENSAJES_CON_VALOR: ErrorBd[] = [
  { code: "22003", message: 'value "56987654321" is out of range for type integer' },
  { code: "22P02", message: `invalid input value for enum motivo_oracion: "${PETICION.motivo}"` },
  { code: "P0001", message: `trigger: ${PETICION.nombre} ${PETICION.apellido}` },
];

const FUERA_DE_CONTEXTO = "`after` was called outside a request scope.";

const HORA = 60 * 60 * 1000;

/** Error de PostgREST cuando la columna no está en producción. */
function faltaColumna(code: string): Respuesta {
  return {
    error: {
      code,
      message:
        code === "PGRST204"
          ? "Could not find the 'acepta_contacto' column of 'peticiones_oracion' in the schema cache"
          : 'column "acepta_contacto" of relation "peticiones_oracion" does not exist',
    },
  };
}

/**
 * Cuerpo como lo manda el formulario: honeypot vacío, abierto hace 12 s.
 * Con `dt: undefined` (JSON lo omite) es un formulario antiguo, sólo con `t`.
 */
function envio(extra: Record<string, unknown> = {}) {
  return { ...PETICION, website: "", t: Date.now() - 12_000, dt: 12_000, ...extra };
}

let ipN = 0;
function req(body: unknown, cabeceras: Record<string, string> = {}) {
  ipN += 1;
  return new Request("https://www.ccmieles.cl/api/peticion", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // Una IP distinta por envío: el rate-limit de la ruta vive en un Map
      // del módulo y se compartiría entre pruebas.
      "x-forwarded-for": `10.2.${Math.floor(ipN / 250)}.${ipN % 250}`,
      ...cabeceras,
    },
    body: JSON.stringify(body),
  });
}

/** Corre lo que la ruta dejó en after(), como Next tras enviar la respuesta. */
async function correrDespues() {
  for (const tarea of h.tareas.splice(0)) await tarea();
}

/**
 * Respondió "recibida", pero no guardó ni avisó nada (descarte anti-bot por
 * tiempo). Queda un aviso en los logs, sin ningún dato de la persona.
 */
async function expectDescarteSilencioso(r: Response) {
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true });
  expect(h.inserts).toHaveLength(0);
  expect(h.after).not.toHaveBeenCalled();
  expect(h.enviarAviso).not.toHaveBeenCalled();
  expect(avisos().mock.calls).toEqual([["[peticion] descarte por tiempo"]]);
}

const errores = () => vi.mocked(console.error);
const avisos = () => vi.mocked(console.warn);

/** Todo lo que la ruta escribió con console.error, como texto. */
const logs = () => inspect(errores().mock.calls, { depth: 5 });

/** Nada de la petición ni del contacto (en cualquier formato) llegó a los logs. */
function expectLogsSinDatos() {
  expect(errores()).toHaveBeenCalled();
  const texto = logs();
  for (const dato of [
    PETICION.nombre,
    PETICION.apellido,
    PETICION.motivo,
    PETICION.descripcion,
    "8765",
    "maria.jose",
    "Maria.Jose",
    "Failing row",
  ]) {
    expect(texto, `el log incluye «${dato}»`).not.toContain(dato);
  }
}

/** Columnas que el script agrega con `add column if not exists` (idempotente). */
function columnasAgregadas(sql: string, tabla: string): Set<string> {
  const cols = new Set<string>();
  const alter = new RegExp(
    `alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:public\\.)?${tabla}\\b([\\s\\S]*?);`,
    "gi",
  );
  for (const m of sql.matchAll(alter)) {
    for (const c of m[1].matchAll(/add\s+column\s+if\s+not\s+exists\s+(\w+)/gi)) {
      cols.add(c[1].toLowerCase());
    }
  }
  return cols;
}

/**
 * Columnas nombradas en un `insert into tabla (…)` de algún script: los
 * diagnósticos que se corren contra producción y fallan si una no existe.
 */
function columnasDeInserts(sql: string, tabla: string): Set<string> {
  const cols = new Set<string>();
  const insert = new RegExp(`insert\\s+into\\s+(?:public\\.)?${tabla}\\s*\\(([^)]*)\\)`, "gi");
  for (const m of sql.matchAll(insert)) {
    for (const c of m[1].split(",")) cols.add(c.trim().toLowerCase());
  }
  return cols;
}

/** El script sin comentarios, `--` y de bloque (que también nombran grants y columnas). */
const sinComentarios = (sql: string) =>
  sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

/** Columnas de cada `grant insert (…) on … to …` que nombra la tabla y el rol. */
function columnasConcedidas(sql: string, tabla: string, rol: string): string[] {
  const cols = new Set<string>();
  const grant = /grant\s+insert\s*\(([^)]*)\)\s*on\s+(?:table\s+)?([^;]*?)\s+to\s+([^;]*);/gi;
  for (const m of sql.matchAll(grant)) {
    const tablas = m[2].split(",").map((t) => t.trim().toLowerCase().replace(/^public\./, ""));
    const roles = m[3].split(",").map((r) => r.trim().toLowerCase());
    if (!tablas.includes(tabla) || !roles.includes(rol)) continue;
    for (const c of m[1].split(",")) cols.add(c.trim().toLowerCase());
  }
  return [...cols];
}

/**
 * Cada `grant … on … to …` (o `revoke … on … from …`) que alcanza la tabla,
 * también con `on all tables in schema public`. Sus privilegios van en
 * minúsculas y cada lista de columnas queda como «(cols)»: `insert (cols)`.
 */
function permisosSobre(sql: string, verbo: "grant" | "revoke", tabla: string) {
  const sentencia = new RegExp(
    `\\b${verbo}\\s+([^;]*?)\\s+on\\s+(?:table\\s+)?([^;]*?)\\s+${verbo === "grant" ? "to" : "from"}\\s+[^;]*;`,
    "gi",
  );
  return [...sql.matchAll(sentencia)]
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
 * `grant insert, update on …`, `grant all …`): deshacen el revoke, y anon
 * vuelve a poder elegir el `id` o la fecha.
 */
function grantsDeTablaEntera(sql: string, tabla: string): string[] {
  return permisosSobre(sql, "grant", tabla)
    .filter((g) => g.privilegios.some((p) => p === "insert" || /^all\b/.test(p)))
    .map((g) => g.texto);
}

/**
 * Si un `revoke` que quita INSERT de la tabla (`revoke insert …`, `revoke all
 * …`, o el de una columna) va después de un `grant insert (…)` de sus
 * columnas: les quita el permiso, y cada envío falla con 42501.
 */
function revokeDespuesDelGrant(sql: string, tabla: string): boolean {
  const grants = permisosSobre(sql, "grant", tabla).filter((g) =>
    g.privilegios.includes("insert (cols)"),
  );
  const revokes = permisosSobre(sql, "revoke", tabla).filter((r) =>
    r.privilegios.some((p) => /^(insert|all)\b/.test(p)),
  );
  return revokes.some((r) => grants.some((g) => r.posicion > g.posicion));
}

beforeEach(() => {
  h.inserts.length = 0;
  h.respuestas.length = 0;
  h.tareas.length = 0;
  h.after.mockReset();
  h.enviarAviso.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("/api/peticion · contacto opcional", () => {
  it("sin la casilla marcada no envía columnas nuevas y avisa sin contacto, después de responder", async () => {
    const r = await POST(req(envio()));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(h.inserts).toEqual([{ tabla: TABLA, fila: BASE }]);

    // El correo queda programado para después de la respuesta.
    expect(h.after).toHaveBeenCalledTimes(1);
    expect(h.enviarAviso).not.toHaveBeenCalled();
    await correrDespues();
    expect(h.enviarAviso).toHaveBeenCalledTimes(1);
    expect(h.enviarAviso.mock.calls[0][0]).toEqual({
      ...PETICION,
      contacto: SIN_CONTACTO,
      recibida: expect.any(Date),
    });
  });

  it.each([false, "true"])(
    "con contactar = %j descarta el teléfono y el correo (sin consentimiento)",
    async (contactar) => {
      const r = await POST(
        req(envio({ contactar, telefono: "+56 9 8765 4321", correo: "maria@ejemplo.cl" })),
      );
      expect(r.status).toBe(200);
      expect(h.inserts[0].fila).toEqual(BASE);
      await correrDespues();
      expect(h.enviarAviso.mock.calls[0][0].contacto).toEqual(SIN_CONTACTO);
    },
  );

  it("con la casilla marcada guarda acepta_contacto, teléfono y correo normalizados", async () => {
    const r = await POST(req(envio(CONTACTO)));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(h.inserts).toEqual([{ tabla: TABLA, fila: FILA_CON_CONTACTO }]);
    // Formato que exige el CHECK peticiones_telefono_formato.
    expect(h.inserts[0].fila.telefono).toMatch(/^[0-9]{10,15}$/);

    await correrDespues();
    expect(h.enviarAviso).toHaveBeenCalledTimes(1);
    expect(h.enviarAviso.mock.calls[0][0]).toEqual({
      ...PETICION,
      contacto: CONTACTO_GUARDADO,
      recibida: expect.any(Date),
    });
  });

  it.each([
    ["sólo WhatsApp", { telefono: "+56 9 8765 4321", correo: "" }, "56987654321", null],
    ["sólo correo", { telefono: " ", correo: "maria@ejemplo.cl" }, null, "maria@ejemplo.cl"],
  ])("con %s guarda el otro dato como null", async (_, datos, telefono, correo) => {
    const r = await POST(req(envio({ contactar: true, ...datos })));
    expect(r.status).toBe(200);
    expect(h.inserts[0].fila).toEqual({ ...BASE, acepta_contacto: true, telefono, correo });
  });

  it.each([
    ["un teléfono inválido", { telefono: "123", correo: "" }],
    ["un correo inválido, aunque el teléfono sirva", { telefono: "+56 9 8765 4321", correo: "maria@ejemplo" }],
    ["un correo sin arroba", { telefono: "", correo: "maria.ejemplo.cl" }],
    ["ni teléfono ni correo", { telefono: "", correo: "   " }],
    ["sin los campos de contacto", {}],
  ])("con la casilla marcada y %s responde 400 sin guardar ni avisar", async (_, datos) => {
    const r = await POST(req(envio({ contactar: true, ...datos })));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "contacto-invalido" });
    expect(h.inserts).toHaveLength(0);
    expect(h.after).not.toHaveBeenCalled();
    expect(h.enviarAviso).not.toHaveBeenCalled();
  });
});

describe("/api/peticion · producción aún sin las columnas de contacto", () => {
  it.each(["PGRST204", "42703"])(
    "con %s reintenta una vez sin el contacto, responde ok y el correo lleva el contacto",
    async (code) => {
      h.respuestas.push(faltaColumna(code), { error: null });
      const r = await POST(req(envio(CONTACTO)));
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ ok: true });
      expect(h.inserts.map((i) => i.fila)).toEqual([FILA_CON_CONTACTO, BASE]);
      expect(errores()).toHaveBeenCalledWith(
        "[peticion] faltan columnas de contacto; correr supabase/peticiones-contacto.sql:",
        code,
      );

      await correrDespues();
      expect(h.enviarAviso).toHaveBeenCalledTimes(1);
      expect(h.enviarAviso.mock.calls[0][0].contacto).toEqual(CONTACTO_GUARDADO);
    },
  );

  it("si el reintento también falla responde 502 y no avisa", async () => {
    h.respuestas.push(faltaColumna("PGRST204"), RLS);
    const r = await POST(req(envio(CONTACTO)));
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ error: "insert-failed" });
    expect(h.inserts).toHaveLength(2);
    expect(errores()).toHaveBeenCalledWith("[peticion] insert:", "42501", RLS.error.message);
    expect(h.after).not.toHaveBeenCalled();
    expect(h.enviarAviso).not.toHaveBeenCalled();
  });

  it("sin contacto no reintenta: si falta una columna de siempre, es otro problema", async () => {
    h.respuestas.push(faltaColumna("PGRST204"));
    const r = await POST(req(envio()));
    expect(r.status).toBe(502);
    expect(h.inserts).toHaveLength(1);
    expect(h.after).not.toHaveBeenCalled();
  });
});

describe("/api/peticion · sin petición guardada no hay correo", () => {
  it("otro error del insert responde 502, sin reintento ni correo", async () => {
    h.respuestas.push(CHECK_CON_FILA);
    const r = await POST(req(envio(CONTACTO)));
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ error: "insert-failed" });
    expect(h.inserts).toHaveLength(1);
    expect(h.after).not.toHaveBeenCalled();
    expect(h.enviarAviso).not.toHaveBeenCalled();
  });

  it("un error de red responde 502 sin correo", async () => {
    h.respuestas.push(new Error("fetch failed"));
    const r = await POST(req(envio(CONTACTO)));
    expect(r.status).toBe(502);
    expect(errores()).toHaveBeenCalledWith("[peticion] inesperado:", "fetch failed");
    expect(h.after).not.toHaveBeenCalled();
  });

  it("con el honeypot lleno finge éxito sin guardar ni avisar", async () => {
    const r = await POST(req(envio({ ...CONTACTO, website: "https://spam.example" })));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(h.inserts).toHaveLength(0);
    expect(h.after).not.toHaveBeenCalled();
    expect(h.enviarAviso).not.toHaveBeenCalled();
  });

  it("sobre 5 envíos por minuto desde una IP responde 429 sin guardar ni avisar", async () => {
    const ip = { "x-forwarded-for": "203.0.113.7" };
    for (let i = 0; i < 5; i++) expect((await POST(req(envio(), ip))).status).toBe(200);
    const r = await POST(req(envio(), ip));
    expect(r.status).toBe(429);
    expect(h.inserts).toHaveLength(5);
    expect(h.after).toHaveBeenCalledTimes(5);
  });
});

describe("/api/peticion · tiempo de llenado (dt, reloj del navegador)", () => {
  it.each([0, 1_000, 2_999, -60_000])(
    "con dt = %i ms (menos de 3 s) descarta en silencio, aunque t diga otra cosa",
    async (dt) => {
      const r = await POST(req(envio({ ...CONTACTO, t: Date.now() - 60_000, dt })));
      await expectDescarteSilencioso(r);
    },
  );

  it("con dt = 3000 justo, guarda", async () => {
    const r = await POST(req(envio({ dt: 3_000 })));
    expect(await r.json()).toEqual({ ok: true });
    expect(h.inserts).toEqual([{ tabla: TABLA, fila: BASE }]);
    expect(avisos()).not.toHaveBeenCalled();
  });

  it("guarda y avisa un formulario que estuvo abierto 4 horas (antes se perdía en silencio)", async () => {
    const r = await POST(req(envio({ ...CONTACTO, t: Date.now() - 4 * HORA, dt: 4 * HORA })));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(h.inserts).toEqual([{ tabla: TABLA, fila: FILA_CON_CONTACTO }]);
    await correrDespues();
    expect(h.enviarAviso).toHaveBeenCalledTimes(1);
    expect(h.enviarAviso.mock.calls[0][0].contacto).toEqual(CONTACTO_GUARDADO);
  });

  it.each([
    ["adelantado 10 minutos", 10 * 60_000],
    ["atrasado 5 horas", -5 * HORA],
  ])("guarda aunque el reloj del navegador esté %s", async (_, desfase) => {
    // t es la hora del navegador al abrir el formulario, hace 20 s.
    const r = await POST(req(envio({ t: Date.now() - 20_000 + desfase, dt: 20_000 })));
    expect(await r.json()).toEqual({ ok: true });
    expect(h.inserts).toHaveLength(1);
    expect(h.after).toHaveBeenCalledTimes(1);
  });
});

describe("/api/peticion · formularios antiguos en caché (sin dt)", () => {
  it("guarda si pasaron entre 3 s y 2 h desde t", async () => {
    for (const hace of [3_500, 12_000, HORA, 2 * HORA - 60_000]) {
      const r = await POST(req(envio({ t: Date.now() - hace, dt: undefined })));
      expect(await r.json()).toEqual({ ok: true });
    }
    expect(h.inserts).toHaveLength(4);
  });

  it.each([
    ["con menos de 3 s", () => Date.now() - 1_000],
    ["con más de 2 h", () => Date.now() - 2 * HORA - 60_000],
    ["sin t", () => undefined],
    ["con un t que no es número", () => "ayer"],
  ])("descarta en silencio %s", async (_, t) => {
    const r = await POST(req(envio({ ...CONTACTO, t: t(), dt: undefined })));
    await expectDescarteSilencioso(r);
  });

  it.each([
    ["texto", "50000"],
    ["null", null],
    ["booleano", true],
    ["objeto", { ms: 50_000 }],
  ])("un dt que no es número (%s) vuelve a la regla de t", async (_, dt) => {
    await expectDescarteSilencioso(await POST(req(envio({ t: Date.now() - 1_000, dt }))));
    const r = await POST(req(envio({ t: Date.now() - 12_000, dt })));
    expect(await r.json()).toEqual({ ok: true });
    expect(h.inserts).toHaveLength(1);
  });
});

describe("/api/peticion · topes de largo", () => {
  it("no corta un emoji por la mitad en el tope de 2000 de la descripción", async () => {
    // 1999 letras + un emoji (2 unidades UTF-16): un slice(0, 2000) dejaba
    // medio emoji suelto y la BD rechazaba el insert en cada reintento.
    const emoji = String.fromCodePoint(0x1f64f);
    const descripcion = "a".repeat(1999) + emoji + " amén";
    const r = await POST(req(envio({ descripcion })));
    expect(await r.json()).toEqual({ ok: true });
    expect(h.inserts[0].fila.descripcion).toBe("a".repeat(1999));
  });

  it("acota nombre y apellido a 80", async () => {
    await POST(req(envio({ nombre: "N".repeat(100), apellido: "A".repeat(100) })));
    expect(h.inserts[0].fila).toMatchObject({ nombre: "N".repeat(80), apellido: "A".repeat(80) });
  });
});

describe("/api/peticion · rate-limit con miles de IPs", () => {
  it("al podar las IPs vencidas del Map conserva la cuenta de las que siguen activas", async () => {
    // Hora fija en el futuro: así también vencen las IPs de las pruebas anteriores.
    const t0 = Date.now() + 10 * 60_000;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(t0);
    const activa = { "x-forwarded-for": "198.51.100.23" };
    for (let i = 0; i < 5; i++) expect((await POST(req(envio(), activa))).status).toBe(200);

    // 30 s después llegan más IPs que el tope del Map (5000): se poda desde la
    // más antigua y la poda tiene que detenerse en la IP activa. Sin nombre,
    // cada envío pasa por el rate-limit y responde 400 sin guardar.
    vi.setSystemTime(t0 + 30_000);
    const incompleto = { website: "", dt: 5_000 };
    for (let i = 0; i < 5_100; i++) {
      const ip = { "x-forwarded-for": `10.77.${Math.floor(i / 250)}.${i % 250}` };
      expect((await POST(req(incompleto, ip))).status).toBe(400);
    }

    // Sigue dentro del mismo minuto: el sexto envío de la IP activa se limita.
    vi.setSystemTime(t0 + 40_000);
    expect((await POST(req(envio(), activa))).status).toBe(429);
    expect(h.inserts).toHaveLength(5);

    // Pasado el minuto vuelve a poder enviar.
    vi.setSystemTime(t0 + 40_000 + 60_000);
    expect((await POST(req(envio(), activa))).status).toBe(200);
  });
});

describe("/api/peticion · el correo no frena ni hace fallar el envío", () => {
  it("si after() falla, responde ok igual: la petición ya quedó guardada", async () => {
    h.after.mockImplementationOnce(() => {
      throw new Error(FUERA_DE_CONTEXTO);
    });
    const r = await POST(req(envio()));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(h.inserts).toHaveLength(1);
    expect(errores()).toHaveBeenCalledWith("[peticion] aviso por correo:", FUERA_DE_CONTEXTO);
  });

  it("si after() lanza algo que no es un Error, no lo loguea tal cual", async () => {
    h.after.mockImplementationOnce(() => {
      throw { aviso: PETICION };
    });
    const r = await POST(req(envio(CONTACTO)));
    expect(await r.json()).toEqual({ ok: true });
    expect(errores()).toHaveBeenCalledWith("[peticion] aviso por correo:", "error desconocido");
    expectLogsSinDatos();
  });

  it("los logs nunca incluyen la petición, el nombre ni el contacto", async () => {
    h.respuestas.push(faltaColumna("PGRST204"), { error: null }); // reintento que sale bien
    await POST(req(envio(CONTACTO)));
    h.respuestas.push(faltaColumna("42703"), RLS); // reintento que falla
    await POST(req(envio(CONTACTO)));
    h.respuestas.push(CHECK_CON_FILA); // details con la fila completa
    await POST(req(envio(CONTACTO)));
    for (const error of MENSAJES_CON_VALOR) {
      h.respuestas.push({ error });
      await POST(req(envio(CONTACTO)));
    }
    h.respuestas.push(new Error("fetch failed")); // error de red
    await POST(req(envio(CONTACTO)));
    h.respuestas.push({ lanzar: { fila: FILA_CON_CONTACTO } }); // algo que no es un Error
    await POST(req(envio(CONTACTO)));
    h.after.mockImplementationOnce(() => {
      throw new Error(FUERA_DE_CONTEXTO);
    });
    await POST(req(envio(CONTACTO)));

    expectLogsSinDatos();
  });
});

describe("/api/peticion · qué se loguea de un insert fallido", () => {
  it("un CHECK rechazado: el código y la regla, nunca el details con la fila", async () => {
    h.respuestas.push(CHECK_CON_FILA);
    expect((await POST(req(envio(CONTACTO)))).status).toBe(502);
    expect(errores()).toHaveBeenCalledWith(
      "[peticion] insert:",
      "23514",
      CHECK_CON_FILA.error.message,
    );
    expect(logs()).not.toContain("Failing row");
  });

  it.each(MENSAJES_CON_VALOR)(
    "un $code (su mensaje copia el valor rechazado): sólo el código",
    async (error) => {
      h.respuestas.push({ error });
      expect((await POST(req(envio(CONTACTO)))).status).toBe(502);
      expect(errores()).toHaveBeenCalledTimes(1);
      expect(errores()).toHaveBeenCalledWith("[peticion] insert:", error.code);
    },
  );

  it("un error sin código: lo dice, sin el mensaje", async () => {
    h.respuestas.push({ error: { code: "", message: `algo raro con ${PETICION.nombre}` } });
    expect((await POST(req(envio()))).status).toBe(502);
    expect(errores()).toHaveBeenCalledWith("[peticion] insert:", "sin-codigo");
  });

  it("si se lanza algo que no es un Error: «error desconocido», nunca el valor", async () => {
    h.respuestas.push({ lanzar: { fila: FILA_CON_CONTACTO } });
    expect((await POST(req(envio(CONTACTO)))).status).toBe(502);
    expect(errores()).toHaveBeenCalledWith("[peticion] inesperado:", "error desconocido");
    expectLogsSinDatos();
  });
});

describe("/api/peticion ↔ columnas de supabase/*.sql", () => {
  it("cada columna que inserta está en los scripts; las de contacto, con add column if not exists", async () => {
    await POST(req(envio()));
    await POST(req(envio(CONTACTO)));
    expect(h.inserts.map((i) => i.tabla)).toEqual([TABLA, TABLA]);
    const [sinContacto, conContacto] = h.inserts.map((i) => Object.keys(i.fila));

    const dir = path.join(process.cwd(), "supabase");
    const leer = (archivo: string) => readFileSync(path.join(dir, archivo), "utf8");
    const conocidas = new Set<string>();
    for (const archivo of readdirSync(dir).filter((n) => n.endsWith(".sql"))) {
      const sql = leer(archivo);
      for (const c of columnasAgregadas(sql, TABLA)) conocidas.add(c);
      for (const c of columnasDeInserts(sql, TABLA)) conocidas.add(c);
    }
    const deContacto = columnasAgregadas(leer("peticiones-contacto.sql"), TABLA);

    // Lo que sólo viaja con contacto lo agrega peticiones-contacto.sql de
    // forma idempotente (un `create table if not exists` no serviría).
    const nuevas = conContacto.filter((c) => !sinContacto.includes(c)).sort();
    expect(nuevas).toEqual(["acepta_contacto", "correo", "telefono"]);
    for (const c of nuevas) {
      expect(deContacto, `${TABLA}.${c} no la agrega peticiones-contacto.sql`).toContain(c);
    }

    // Sin contacto sólo van columnas de siempre: la ruta funciona aunque
    // todavía no se haya corrido peticiones-contacto.sql.
    for (const c of sinContacto) {
      expect(conocidas, `${TABLA}.${c} no aparece en ningún script`).toContain(c);
      expect(deContacto, `${TABLA}.${c} depende de peticiones-contacto.sql`).not.toContain(c);
    }
  });

  /*
   * La ruta guarda con la llave pública (anon), que sólo puede enviar las
   * columnas del `grant insert (…)` de peticiones-contacto.sql: si la ruta
   * envía una columna nueva y el script no la concede, cada petición falla
   * con 42501.
   */
  it.each(["anon", "authenticated"])(
    "%s puede enviar exactamente las columnas que inserta la ruta, con y sin contacto",
    async (rol) => {
      await POST(req(envio()));
      await POST(req(envio(CONTACTO)));
      expect(h.inserts.map((i) => i.tabla)).toEqual([TABLA, TABLA]);
      // Con contacto, todos los campos llenos: cada clave posible está en la fila.
      expect(Object.values(h.inserts[1].fila)).not.toContain(null);

      const sql = sinComentarios(
        readFileSync(path.join(process.cwd(), "supabase", "peticiones-contacto.sql"), "utf8"),
      );
      const concedidas = columnasConcedidas(sql, TABLA, rol);
      for (const [i, { fila }] of h.inserts.entries()) {
        for (const clave of Object.keys(fila)) {
          expect(
            concedidas,
            `${TABLA}.${clave} (envío ${i === 0 ? "sin" : "con"} contacto) no está en el grant insert (…) para ${rol}`,
          ).toContain(clave);
        }
      }
      // Una columna de más (id, created_at…) deja elegir el id o la fecha.
      const enviadas = new Set(h.inserts.flatMap((i) => Object.keys(i.fila)));
      expect(concedidas.sort()).toEqual([...enviadas].sort());
    },
  );

  it("el permiso de INSERT de la tabla se quita y no se vuelve a dar entero", () => {
    const sql = sinComentarios(
      readFileSync(path.join(process.cwd(), "supabase", "peticiones-contacto.sql"), "utf8"),
    );
    expect(sql).toMatch(
      /revoke\s+insert\s+on\s+public\.peticiones_oracion\s+from\s+public\s*,\s*anon\s*,\s*authenticated\s*;/i,
    );
    expect(
      grantsDeTablaEntera(sql, TABLA),
      `${TABLA}: un grant de toda la tabla deshace el de columnas`,
    ).toEqual([]);
    expect(
      revokeDespuesDelGrant(sql, TABLA),
      `${TABLA}: un revoke posterior quita los permisos por columna`,
    ).toBe(false);
  });

  // La fila 16 del diagnóstico repite a mano las columnas del grant: si una
  // columna nueva va al grant y no a su lista, la fila sale ❌ aunque todo
  // funcione.
  it("la fila 16 del diagnóstico permite las mismas columnas que el grant", () => {
    const sql = sinComentarios(
      readFileSync(path.join(process.cwd(), "supabase", "peticiones-contacto.sql"), "utf8"),
    );
    const inicio = sql.indexOf("prueba := '16.");
    expect(inicio, "no se encontró la fila 16 del diagnóstico").toBeGreaterThan(-1);
    const lista = sql.slice(inicio).match(/attname\s+not\s+in\s*\(([^)]*)\)/i);
    expect(lista, "la fila 16 no tiene su lista de columnas (attname not in …)").not.toBeNull();
    const permitidas = [...lista![1].matchAll(/'([^']*)'/g)].map((m) => m[1]).sort();
    // La fila revisa anon y authenticated con la misma lista.
    for (const rol of ["anon", "authenticated"]) {
      expect(permitidas, `fila 16 frente al grant insert (…) para ${rol}`).toEqual(
        columnasConcedidas(sql, TABLA, rol).sort(),
      );
    }
  });
});
