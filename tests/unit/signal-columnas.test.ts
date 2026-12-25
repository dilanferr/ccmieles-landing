import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/*
 * Regresión del incidente de diciembre 2026: /api/signal enviaba `referrer`
 * a page_views, una columna que nunca existió en producción. Cada inserción
 * fallaba en silencio y durante meses no se registró ninguna visita.
 */

const { inserts } = vi.hoisted(() => {
  // La ruta lee TRACK_LOCAL al importarse: se borra antes del import para que
  // la prueba de localhost no dependa de la consola que corre las pruebas.
  delete process.env.TRACK_LOCAL;
  return { inserts: [] as { tabla: string; fila: Record<string, unknown> }[] };
});

vi.mock("@/src/utils/supabase-public", () => ({
  createPublicClient: () => ({
    from: (tabla: string) => ({
      insert: async (fila: Record<string, unknown>) => {
        // Para probar la salida por un error inesperado (red, cliente…).
        if (fila.session_id === "s-explota") throw new Error("sin conexión");
        inserts.push({ tabla, fila });
        return { error: null };
      },
    }),
  }),
}));

import { POST } from "@/app/api/signal/route";

/**
 * Columnas que algún script de supabase/ agrega con `add column if not
 * exists`. Un `create table if not exists` NO cuenta: no agrega columnas a
 * una tabla que ya existe, y así quedó `referrer` fuera de producción.
 */
function columnasAgregadas(tabla: string): Set<string> {
  const dir = path.join(process.cwd(), "supabase");
  const cols = new Set<string>();
  for (const archivo of readdirSync(dir).filter((n) => n.endsWith(".sql"))) {
    const sql = readFileSync(path.join(dir, archivo), "utf8");
    const alter = new RegExp(
      `alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:public\\.)?${tabla}\\b([\\s\\S]*?);`,
      "gi",
    );
    for (const m of sql.matchAll(alter)) {
      for (const c of m[1].matchAll(/add\s+column\s+if\s+not\s+exists\s+(\w+)/gi)) {
        cols.add(c[1].toLowerCase());
      }
    }
  }
  return cols;
}

const REPARACION = path.join(process.cwd(), "supabase", "reparacion-2026-12.sql");

/** El script sin comentarios, `--` y de bloque (que también nombran grants y columnas). */
const sinComentarios = (sql: string) =>
  sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

/**
 * Columnas de cada `grant insert (…) on … to …` del script que nombra la
 * tabla y el rol. Sin el permiso de una columna, cada insert que la nombre
 * falla con 42501, y /api/signal igual responde 204: se pierden en silencio.
 */
function columnasConcedidas(sql: string, tabla: string, rol: string): Set<string> {
  const cols = new Set<string>();
  const grant = /grant\s+insert\s*\(([^)]*)\)\s*on\s+(?:table\s+)?([^;]*?)\s+to\s+([^;]*);/gi;
  for (const m of sinComentarios(sql).matchAll(grant)) {
    const tablas = m[2].split(",").map((t) => t.trim().toLowerCase().replace(/^public\./, ""));
    const roles = m[3].split(",").map((r) => r.trim().toLowerCase());
    if (!tablas.includes(tabla) || !roles.includes(rol)) continue;
    for (const c of m[1].split(",")) cols.add(c.trim().toLowerCase());
  }
  return cols;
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
 * `grant insert, select on …`, `grant all …`): deshacen el revoke, y anon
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

/** El texto entre el paréntesis que abre en `inicio` y el que lo cierra. */
function entreParentesis(texto: string, inicio: number): string {
  let nivel = 0;
  for (let i = inicio; i < texto.length; i++) {
    if (texto[i] === "(") nivel++;
    else if (texto[i] === ")" && --nivel === 0) return texto.slice(inicio + 1, i);
  }
  throw new Error(`paréntesis sin cerrar en la posición ${inicio}`);
}

// Espacio duro (U+00A0) armado con su código: escrito tal cual sería invisible.
const NBSP = String.fromCharCode(0xa0);

const UA_MOVIL =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

let ipN = 0;
/** Un texto como `body` se envía tal cual (cuerpo vacío o JSON roto). */
function req(body: object | string, cabeceras: Record<string, string> = {}) {
  ipN += 1;
  return new Request("https://www.ccmieles.cl/api/signal", {
    method: "POST",
    headers: {
      origin: "https://www.ccmieles.cl",
      "user-agent": UA_MOVIL,
      "x-forwarded-for": `10.0.${Math.floor(ipN / 250)}.${ipN % 250}`,
      "content-type": "application/json",
      ...cabeceras,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const VISTA = {
  type: "page_view",
  path: "/eventos",
  session_id: "s-columnas",
  referrer: "https://www.google.com/",
  device: "mobile",
  utm_source: "whatsapp",
  utm_medium: "grupo",
  utm_campaign: "aniversario",
};

const EVENTO = {
  type: "event",
  name: "duration",
  path: "/eventos",
  session_id: "s-columnas",
  device: "mobile",
  meta: { ms: 4200 },
};

beforeEach(() => {
  inserts.length = 0;
});

describe("/api/signal ↔ columnas de producción (supabase/*.sql)", () => {
  it("cada clave que inserta existe como columna agregada por un script", async () => {
    await POST(req(VISTA));
    await POST(req(EVENTO));

    expect(inserts.map((i) => i.tabla)).toEqual(["page_views", "page_events"]);
    for (const { tabla, fila } of inserts) {
      const columnas = columnasAgregadas(tabla);
      for (const clave of Object.keys(fila)) {
        expect(columnas, `${tabla}.${clave} no la agrega ningún script`).toContain(clave);
      }
    }
  });

  it("no envía la fecha: la pone la base de datos (la RLS rechaza otras)", async () => {
    await POST(req({ ...VISTA, session_id: "s-fecha", creado_at: "2099-01-01" }));
    expect(inserts[0].fila).not.toHaveProperty("creado_at");
  });
});

describe("/api/signal ↔ permisos de INSERT por columna (reparacion-2026-12.sql)", () => {
  /** Las claves de cada tabla, con todos los campos opcionales presentes. */
  async function clavesEnviadas(): Promise<Record<string, string[]>> {
    const geo = { "x-vercel-ip-country": "CL", "x-vercel-ip-city": "Santiago" };
    await POST(req({ ...VISTA, session_id: "s-grant", duration_ms: 4200 }, geo));
    await POST(req({ ...EVENTO, session_id: "s-grant", referrer: "https://www.google.com/" }, geo));
    expect(inserts.map((i) => i.tabla)).toEqual(["page_views", "page_events"]);
    // Ningún campo quedó vacío: así cada clave posible está en la fila.
    for (const { fila } of inserts) expect(Object.values(fila)).not.toContain(null);
    return Object.fromEntries(inserts.map((i) => [i.tabla, Object.keys(i.fila).sort()]));
  }

  it.each(["anon", "authenticated"])(
    "%s puede enviar exactamente las columnas que inserta la ruta (ni una de más)",
    async (rol) => {
      const sql = readFileSync(REPARACION, "utf8");
      const enviadas = await clavesEnviadas();
      for (const tabla of ["page_views", "page_events"]) {
        const concedidas = [...columnasConcedidas(sql, tabla, rol)].sort();
        // Una clave sin permiso: cada señal falla con 42501 (y responde 204).
        for (const clave of enviadas[tabla]) {
          expect(concedidas, `${tabla}.${clave} no está en el grant insert (…) para ${rol}`).toContain(clave);
        }
        // Una columna de más (id, creado_at…) deja elegir el id o la fecha.
        expect(concedidas, `${tabla}: el grant insert (…) para ${rol}`).toEqual(enviadas[tabla]);
      }
    },
  );

  it("el permiso de INSERT de la tabla se quita y no se vuelve a dar entero", () => {
    const sql = sinComentarios(readFileSync(REPARACION, "utf8"));
    expect(sql).toMatch(
      /revoke\s+insert\s+on\s+public\.page_views\s*,\s*public\.page_events\s+from\s+public\s*,\s*anon\s*,\s*authenticated\s*;/i,
    );
    for (const tabla of ["page_views", "page_events"]) {
      expect(
        grantsDeTablaEntera(sql, tabla),
        `${tabla}: un grant de toda la tabla deshace el de columnas`,
      ).toEqual([]);
      expect(
        revokeDespuesDelGrant(sql, tabla),
        `${tabla}: un revoke posterior quita los permisos por columna`,
      ).toBe(false);
    }
  });

  /*
   * La fila 19 del diagnóstico repite a mano las columnas del grant en dos
   * listas: `not in (…)` (columnas de más) y `(values …)` (las que faltan).
   * Si una columna nueva va al grant y no a esas listas, la fila sale ❌
   * aunque todo funcione.
   */
  it("las dos listas de la fila 19 del diagnóstico son las columnas del grant", () => {
    const sql = sinComentarios(readFileSync(REPARACION, "utf8"));
    const inicio = sql.indexOf("prueba := '19.");
    expect(inicio, "no se encontró la fila 19 del diagnóstico").toBeGreaterThan(-1);
    const fila19 = sql.slice(inicio);
    const listas = [...fila19.matchAll(/not\s+in\s*\(|\(\s*values\b/gi)]
      .map((m) => entreParentesis(fila19, m.index! + m[0].indexOf("(")))
      .map((lista) =>
        [...lista.matchAll(/\(\s*'(page_views|page_events)'\s*,\s*'(\w+)'\s*\)/g)]
          .map((p) => `${p[1]}.${p[2]}`)
          .sort(),
      )
      // Quedan fuera las de roles: (values ('anon'), ('authenticated')).
      .filter((pares) => pares.length > 0);
    const concedidas = ["page_views", "page_events"]
      .flatMap((t) => [...columnasConcedidas(sql, t, "anon")].map((c) => `${t}.${c}`))
      .sort();
    expect(listas, "la fila 19 debería tener dos listas de columnas").toHaveLength(2);
    for (const [i, pares] of listas.entries()) {
      expect(pares, `lista ${i + 1} de la fila 19 frente al grant insert (…)`).toEqual(concedidas);
    }
  });
});

describe("/api/signal · ubicación detrás de Cloudflare", () => {
  it("usa el país del visitante y no la ciudad del nodo de Cloudflare", async () => {
    await POST(
      req(
        { ...VISTA, session_id: "s-cf" },
        {
          "cf-ray": "8f1a2b3c4d5e6f70-SCL",
          "cf-connecting-ip": "200.1.2.3",
          "cf-ipcountry": "CL",
          // Vercel pone aquí la IP que se le conectó: un nodo de Cloudflare.
          "x-real-ip": "162.158.1.1",
          "x-vercel-ip-country": "US",
          "x-vercel-ip-city": "San%20Francisco",
        },
      ),
    );
    expect(inserts[0].fila).toMatchObject({ country: "CL", city: null });
  });

  it("no cree en cabeceras cf-* inventadas (conexión directa a Vercel)", async () => {
    await POST(
      req(
        { ...VISTA, session_id: "s-cf-falso" },
        {
          "cf-ray": "8f1a2b3c4d5e6f70-SCL",
          "cf-connecting-ip": "200.1.2.3",
          "cf-ipcountry": "US",
          "x-real-ip": "203.0.113.7",
          "x-vercel-ip-country": "CL",
          "x-vercel-ip-city": "Vi%C3%B1a%20del%20Mar",
        },
      ),
    );
    expect(inserts[0].fila).toMatchObject({ country: "CL", city: "Viña del Mar" });
  });

  it("sin Cloudflare usa la ubicación de Vercel", async () => {
    await POST(
      req(
        { ...VISTA, session_id: "s-vercel" },
        { "x-vercel-ip-country": "CL", "x-vercel-ip-city": "Vi%C3%B1a%20del%20Mar" },
      ),
    );
    expect(inserts[0].fila).toMatchObject({ country: "CL", city: "Viña del Mar" });
  });
});

describe("/api/signal · filtros", () => {
  it("descarta bots, otros orígenes y localhost (sin TRACK_LOCAL)", async () => {
    const r1 = await POST(
      req({ ...VISTA, session_id: "s-bot" }, {
        "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      }),
    );
    const r2 = await POST(req({ ...VISTA, session_id: "s-ext" }, { origin: "https://otro-sitio.cl" }));
    const r3 = await POST(req({ ...VISTA, session_id: "s-local" }, { origin: "http://localhost:3000" }));
    expect([r1.status, r2.status, r3.status]).toEqual([204, 204, 204]);
    expect(inserts).toHaveLength(0);
  });

  it("no descarta navegadores reales con nombres parecidos a bots", async () => {
    for (const ua of [
      "Mozilla/5.0 (Linux; Android 10; CUBOT KINGKONG 5 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15",
    ]) {
      await POST(req({ ...VISTA, session_id: `s-ua-${ua.length}` }, { "user-agent": ua }));
    }
    expect(inserts).toHaveLength(2);
  });

  it("limita a 60 señales por minuto por sesión, aunque cambie la IP", async () => {
    const estados: number[] = [];
    for (let i = 0; i < 61; i++) {
      estados.push((await POST(req({ ...VISTA, session_id: "s-limite" }))).status);
    }
    expect(estados.slice(0, 60).every((s) => s === 204)).toBe(true);
    expect(estados[60]).toBe(429);
    expect(inserts).toHaveLength(60);
  });

  it("descarta un meta demasiado grande", async () => {
    await POST(req({ ...EVENTO, session_id: "s-meta", meta: { texto: "x".repeat(2000) } }));
    expect(inserts[0].fila.meta).toEqual({});
  });

  it("descarta señales cuya ruta no es una ruta del sitio", async () => {
    // "__proto__" o "constructor" como clave rompen los conteos por ruta de
    // los paneles; "//evil" sería otro dominio.
    const rutas: unknown[] = ["__proto__", "constructor", "//evil", 123, "", null];
    for (const [i, path] of rutas.entries()) {
      const r1 = await POST(req({ ...VISTA, session_id: `s-ruta-v${i}`, path }));
      const r2 = await POST(req({ ...EVENTO, session_id: `s-ruta-e${i}`, path }));
      expect([r1.status, r2.status]).toEqual([204, 204]);
    }
    const sinRuta = await POST(req({ type: "page_view", session_id: "s-ruta-x" }));
    expect(sinRuta.status).toBe(204);
    expect(inserts).toHaveLength(0);
  });
});

describe("/api/signal · limpieza de datos", () => {
  it("redondea duration_ms antes de validar que quepa en un int", async () => {
    const valores: unknown[] = [2147483647.6, 1234.4, 2147483647.4, -1, "1234", null];
    for (const [i, duration_ms] of valores.entries()) {
      await POST(req({ ...VISTA, session_id: `s-dur-${i}`, duration_ms }));
    }
    expect(inserts.map((i) => i.fila.duration_ms)).toEqual([
      null,
      1234,
      2147483647,
      null,
      null,
      null,
    ]);
  });

  it("quita los espacios de los UTM y deja null los vacíos", async () => {
    await POST(
      req({
        ...VISTA,
        session_id: "s-utm",
        utm_source: "  whatsapp\n",
        utm_medium: NBSP + "grupo\t",
        utm_campaign: "   ",
      }),
    );
    expect(inserts[0].fila).toMatchObject({
      utm_source: "whatsapp",
      utm_medium: "grupo",
      utm_campaign: null,
    });
  });

  it.each([
    ["sólo espacios", "   "],
    ["espacios duros, tabs y saltos", NBSP + "\t\n" + NBSP],
    ["vacío", ""],
    ["que no es texto", 123],
    ["null", null],
    ["ausente", undefined],
  ])("descarta un evento con nombre %s: no guarda evento ni vista", async (_caso, name) => {
    const r = await POST(req({ ...EVENTO, session_id: "s-nombre-vacio", name }));
    expect(r.status).toBe(204);
    expect(r.headers.get("x-ccm-geo")).toBe("vercel");
    expect(inserts).toHaveLength(0);
  });

  it("quita los espacios del nombre del evento y de la ruta", async () => {
    await POST(
      req({ ...EVENTO, session_id: "s-nombre", name: NBSP + " duration\n", path: "/eventos \t" }),
    );
    await POST(req({ ...VISTA, session_id: "s-nombre", path: "/eventos" + NBSP }));
    expect(inserts.map((i) => [i.tabla, i.fila.path, i.fila.name])).toEqual([
      ["page_events", "/eventos", "duration"],
      ["page_views", "/eventos", undefined],
    ]);
  });

  it.each([
    ["sólo espacios", "   "],
    ["espacios duros, tabs y saltos", NBSP + "\t\n" + NBSP],
    ["vacíos", ""],
    ["que no son texto", 123],
  ])("deja null (nunca \"\") los textos opcionales %s", async (_caso, v) => {
    const vacios = {
      session_id: v,
      referrer: v,
      device: v,
      utm_source: v,
      utm_medium: v,
      utm_campaign: v,
    };
    const rv = await POST(req({ ...VISTA, ...vacios }));
    const re = await POST(req({ ...EVENTO, ...vacios }));
    expect([rv.status, re.status]).toEqual([204, 204]);
    expect(inserts.map((i) => i.tabla)).toEqual(["page_views", "page_events"]);
    expect(inserts[0].fila).toMatchObject({
      session_id: null,
      referrer: null,
      device: null,
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
    });
    expect(inserts[1].fila).toMatchObject({
      session_id: null,
      referrer: null,
      device: null,
      name: "duration",
    });
    for (const { fila } of inserts) expect(Object.values(fila)).not.toContain("");
  });

  it("quita los espacios de la sesión y del dispositivo", async () => {
    await POST(req({ ...VISTA, session_id: " s-recorte\t", device: NBSP + "mobile " }));
    expect(inserts[0].fila).toMatchObject({ session_id: "s-recorte", device: "mobile" });
  });

  it.each([
    ["https://mail.google.com/mail/u/0/#inbox?x=1", "https://mail.google.com/"],
    ["https://usuario:clave@www.Ejemplo.cl:8080/ruta?q=1", "https://www.ejemplo.cl:8080/"],
    ["android-app://com.google.android.gm/", "android-app://com.google.android.gm/"],
    ["not a url", null],
    ["javascript:alert(1)", null],
    ["", null],
  ])("del referrer %j guarda sólo el sitio: %j", async (referrer, esperado) => {
    await POST(req({ ...VISTA, session_id: "s-ref", referrer }));
    await POST(req({ ...EVENTO, session_id: "s-ref", referrer }));
    expect(inserts.map((i) => [i.tabla, i.fila.referrer])).toEqual([
      ["page_views", esperado],
      ["page_events", esperado],
    ]);
  });
});

describe("/api/signal · cabecera x-ccm-geo (verificación en producción)", () => {
  // Pasó de verdad por Cloudflare: Vercel pone en x-real-ip la IP que se le
  // conectó, un nodo de Cloudflare (162.158.0.0/15). Los países distintos
  // permiten ver de qué rama salió la ubicación guardada.
  const VIA_CF = {
    "cf-ray": "8f1a2b3c4d5e6f70-SCL",
    "cf-connecting-ip": "200.1.2.3",
    "cf-ipcountry": "CL",
    "x-real-ip": "162.158.1.1",
    "x-vercel-ip-country": "US",
  };
  const UA_BOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
  const geo = (r: Response) => [r.status, r.headers.get("x-ccm-geo")];

  it("un bot recibe 204 con la cabecera y no se guarda nada (la sonda de producción)", async () => {
    const viaCf = await POST(req({ ...VISTA, session_id: "s-geo-bot" }, { ...VIA_CF, "user-agent": UA_BOT }));
    const directo = await POST(req({ ...VISTA, session_id: "s-geo-bot" }, { "user-agent": "curl/8.4.0" }));
    expect(geo(viaCf)).toEqual([204, "cloudflare"]);
    expect(geo(directo)).toEqual([204, "vercel"]);
    expect(inserts).toHaveLength(0);
  });

  it("también va en las señales descartadas por ruta, cuerpo u origen", async () => {
    const respuestas = [
      await POST(req({ ...VISTA, session_id: "s-geo-ruta", path: "__proto__" }, VIA_CF)),
      await POST(req("", VIA_CF)),
      await POST(req("{no es json", VIA_CF)),
      await POST(req({ ...VISTA, session_id: "s-geo-origen" }, { ...VIA_CF, origin: "https://otro-sitio.cl" })),
      await POST(req({ ...VISTA, session_id: "s-geo-ruta-directa", path: "//evil" })),
    ];
    expect(respuestas.map(geo)).toEqual([
      [204, "cloudflare"],
      [204, "cloudflare"],
      [204, "cloudflare"],
      [204, "cloudflare"],
      [204, "vercel"],
    ]);
    expect(inserts).toHaveLength(0);
  });

  it("y en el 429 del rate-limit", async () => {
    const respuestas: Response[] = [];
    for (let i = 0; i < 61; i++) {
      respuestas.push(await POST(req({ ...VISTA, session_id: "s-geo-429" }, VIA_CF)));
    }
    expect(geo(respuestas[59])).toEqual([204, "cloudflare"]);
    expect(geo(respuestas[60])).toEqual([429, "cloudflare"]);
  });

  it("y al guardar una vista o un evento", async () => {
    const vista = await POST(req({ ...VISTA, session_id: "s-geo-ok" }, VIA_CF));
    const evento = await POST(req({ ...EVENTO, session_id: "s-geo-ok" }, { "x-vercel-ip-country": "US" }));
    expect(geo(vista)).toEqual([204, "cloudflare"]);
    expect(geo(evento)).toEqual([204, "vercel"]);
    expect(inserts.map((i) => [i.tabla, i.fila.country])).toEqual([
      ["page_views", "CL"],
      ["page_events", "US"],
    ]);
  });

  it("y ante un error inesperado al guardar", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const r = await POST(req({ ...VISTA, session_id: "s-explota" }, VIA_CF));
      expect(geo(r)).toEqual([204, "cloudflare"]);
      expect(log).toHaveBeenCalledWith("[signal] inesperado:", "sin conexión");
    } finally {
      log.mockRestore();
    }
  });

  it.each([
    ["cloudflare", "IP de conexión de Cloudflare en x-real-ip, con cf-connecting-ip", VIA_CF],
    [
      "cloudflare",
      "IP de conexión de Cloudflare en x-forwarded-for, con cf-connecting-ip",
      {
        "cf-connecting-ip": "200.1.2.3",
        "cf-ipcountry": "CL",
        "x-forwarded-for": "172.70.1.1",
        "x-vercel-ip-country": "US",
      },
    ],
    [
      "vercel",
      "IP de conexión de Cloudflare, sin cf-connecting-ip",
      { "cf-ipcountry": "CL", "x-real-ip": "162.158.1.1", "x-vercel-ip-country": "US" },
    ],
    ["vercel", "cf-* inventadas, conexión directa a Vercel", { ...VIA_CF, "x-real-ip": "203.0.113.7" }],
    ["vercel", "sin cabeceras cf-*", { "x-vercel-ip-country": "US" }],
  ])("x-ccm-geo: %s (%s), y la fila guarda la ubicación de esa rama", async (esperado, _caso, cabeceras) => {
    const r = await POST(req({ ...VISTA, session_id: "s-geo-rama" }, cabeceras));
    expect(geo(r)).toEqual([204, esperado]);
    expect(inserts[0].fila.country).toBe(esperado === "cloudflare" ? "CL" : "US");
  });
});
