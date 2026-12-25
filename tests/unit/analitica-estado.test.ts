import { describe, it, expect } from "vitest";
import {
  INACTIVA_MS,
  MAX_FILAS,
  SIN_RUTA,
  agruparDispositivos,
  cuenta,
  diasCalendario,
  esMuestraParcial,
  estadoAnalitica,
  etiquetaRuta,
  fechaHoraCorta,
  filasDe,
  legible,
  notaAnalitica,
  paginasMasVistas,
  sumarPorEtiqueta,
  textoDe,
  ultimaVisita,
  valorPropio,
  vistasPorRuta,
} from "@/app/(admin)/admin/_components/analitica-estado";

const AHORA = Date.parse("2026-12-13T15:00:00Z");

describe("estadoAnalitica", () => {
  it("una tabla inexistente es 'sin-tabla' (no '0 visitas')", () => {
    for (const code of ["PGRST205", "42P01"]) {
      const e = estadoAnalitica({ error: { code, message: "no existe" }, data: null }, AHORA);
      expect(e).toEqual({ tipo: "sin-tabla", detalle: `${code}: no existe` });
    }
  });

  it("cualquier otro error se muestra con su código", () => {
    const e = estadoAnalitica(
      { error: { code: "42703", message: 'column "referrer" does not exist' }, data: null },
      AHORA,
    );
    expect(e).toEqual({ tipo: "error", detalle: '42703: column "referrer" does not exist' });
    expect(estadoAnalitica({ error: {}, data: null }, AHORA)).toEqual({
      tipo: "error",
      detalle: "?: sin detalle",
    });
  });

  it("sin filas es 'sin-visitas'", () => {
    expect(estadoAnalitica({ error: null, data: [] }, AHORA)).toEqual({ tipo: "sin-visitas" });
    expect(estadoAnalitica({ error: null, data: null }, AHORA)).toEqual({ tipo: "sin-visitas" });
  });

  it("distingue una visita reciente de una antigua (72 h)", () => {
    const reciente = new Date(AHORA - 3600 * 1000).toISOString();
    const antigua = new Date(AHORA - INACTIVA_MS - 1000).toISOString();
    expect(estadoAnalitica({ error: null, data: [{ creado_at: reciente }] }, AHORA)).toEqual({
      tipo: "ok",
      ultima: reciente,
    });
    expect(estadoAnalitica({ error: null, data: [{ creado_at: antigua }] }, AHORA)).toEqual({
      tipo: "inactiva",
      ultima: antigua,
    });
  });
});

describe("legible / ultimaVisita / notaAnalitica", () => {
  it("sólo 'ok' se informa como Operativo", () => {
    expect(notaAnalitica({ tipo: "ok", ultima: "2026-12-13T14:00:00Z" })).toBeUndefined();
    expect(notaAnalitica({ tipo: "sin-visitas" })).toBe("sin visitas registradas");
    expect(notaAnalitica({ tipo: "sin-tabla", detalle: "x" })).toBe("sin conectar");
    expect(notaAnalitica({ tipo: "error", detalle: "x" })).toBe("error al leer");
    expect(notaAnalitica({ tipo: "inactiva", ultima: "2026-12-01T14:00:00Z" })).toMatch(
      /^sin visitas desde /,
    );
  });

  it("los errores no son legibles; 0 visitas sí", () => {
    expect(legible({ tipo: "error", detalle: "x" })).toBe(false);
    expect(legible({ tipo: "sin-tabla", detalle: "x" })).toBe(false);
    expect(legible({ tipo: "sin-visitas" })).toBe(true);
    expect(ultimaVisita({ tipo: "sin-visitas" })).toBeNull();
    expect(ultimaVisita({ tipo: "inactiva", ultima: "u" })).toBe("u");
  });
});

describe("paginasMasVistas", () => {
  it("cuenta y ordena de más a menos vista; los empates, en orden de llegada", () => {
    const filas = ["/", "/eventos", "/", "/nosotros", "/eventos", "/"].map((path) => ({ path }));
    expect(paginasMasVistas(filas, 2)).toEqual([
      { path: "/", n: 3 },
      { path: "/eventos", n: 2 },
    ]);
    expect(paginasMasVistas([], 6)).toEqual([]);
  });

  it("rutas con nombres de Object.prototype se cuentan como cualquier otra", () => {
    const filas = ["constructor", "/", "__proto__", "toString", "constructor", "hasOwnProperty"].map(
      (path) => ({ path }),
    );
    expect(paginasMasVistas(filas, 10)).toEqual([
      { path: "constructor", n: 2 },
      { path: "/", n: 1 },
      { path: "__proto__", n: 1 },
      { path: "toString", n: 1 },
      { path: "hasOwnProperty", n: 1 },
    ]);
  });
});

describe("diasCalendario · días calendario de Chile", () => {
  const DIA_MS = 24 * 3600 * 1000;

  /** n claves distintas y consecutivas (sin saltos ni repetidas) que terminan hoy. */
  function revisar(ahoraMs: number, n: number, hoy: string) {
    const dias = diasCalendario(ahoraMs, n);
    const claves = dias.map((d) => d.key);
    expect(claves).toHaveLength(n);
    expect(new Set(claves).size).toBe(n);
    expect(claves[n - 1]).toBe(hoy);
    for (let i = 1; i < n; i++) {
      // "YYYY-MM-DD" se interpreta en UTC: días seguidos distan 24 h justas.
      expect(Date.parse(claves[i]) - Date.parse(claves[i - 1])).toBe(DIA_MS);
    }
    for (const d of dias) expect(d.key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  }

  it("fin del horario de verano (sábado 4 de abril dura 25 h): no repite el día", () => {
    const ahora = Date.parse("2026-04-05T23:30:00-04:00");
    // Restando 24 h salía 2026-04-04 dos veces.
    expect(diasCalendario(ahora, 3).map((d) => d.key)).toEqual([
      "2026-04-03",
      "2026-04-04",
      "2026-04-05",
    ]);
    revisar(ahora, 30, "2026-04-05");
  });

  it("inicio del horario de verano (domingo 6 de septiembre dura 23 h): no salta el día", () => {
    const ahora = Date.parse("2026-09-07T00:30:00-03:00");
    // Restando 24 h faltaba 2026-09-06.
    expect(diasCalendario(ahora, 3).map((d) => d.key)).toEqual([
      "2026-09-05",
      "2026-09-06",
      "2026-09-07",
    ]);
    revisar(ahora, 30, "2026-09-07");
  });

  it("un día común, y el cambio de mes y de año", () => {
    revisar(Date.parse("2026-12-13T12:00:00-03:00"), 30, "2026-12-13");
    expect(diasCalendario(Date.parse("2026-12-13T12:00:00-03:00"), 30)[0].key).toBe("2026-11-14");
    expect(diasCalendario(Date.parse("2027-01-02T09:00:00-03:00"), 4).map((d) => d.key)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("'hoy' es la fecha de Chile, no la de UTC", () => {
    // 23:00 del 13 en Chile = 02:00 del 14 en UTC.
    revisar(Date.parse("2026-12-14T02:00:00Z"), 7, "2026-12-13");
  });

  it("etiqueta corta con el día y el mes", () => {
    const [d] = diasCalendario(Date.parse("2026-04-05T23:30:00-04:00"), 1);
    expect(d.label).toMatch(/05.*abr/i);
    expect(diasCalendario(Date.now(), 0)).toEqual([]);
  });
});

// El conteo exacto y la muestra son dos lecturas separadas: entre una y otra
// pueden entrar visitas nuevas. "Muestra parcial" sólo si la muestra llegó al
// tope; si no, nada se recortó aunque el conteo sea mayor.
describe("esMuestraParcial", () => {
  it("es parcial si la muestra llegó al tope y el conteo es mayor", () => {
    expect(esMuestraParcial(MAX_FILAS, MAX_FILAS + 1, MAX_FILAS)).toBe(true);
    expect(esMuestraParcial(1000, 25_000, 1000)).toBe(true);
  });

  it("no es parcial si la muestra no llegó al tope, aunque el conteo sea mayor", () => {
    // Llegaron visitas entre el conteo y la muestra: nada se recortó.
    expect(esMuestraParcial(998, 1003, 1000)).toBe(false);
    expect(esMuestraParcial(0, 5, 1000)).toBe(false);
  });

  it("no es parcial si el conteo no supera la muestra", () => {
    expect(esMuestraParcial(1000, 1000, 1000)).toBe(false);
    expect(esMuestraParcial(1000, 0, 1000)).toBe(false);
  });
});

describe("valorPropio", () => {
  const dic = { mobile: "Móvil", desktop: "Escritorio" };

  it("devuelve el valor de una clave propia", () => {
    expect(valorPropio(dic, "mobile")).toBe("Móvil");
  });

  it("no devuelve miembros de Object.prototype", () => {
    for (const k of ["__proto__", "constructor", "toString", "hasOwnProperty", "valueOf", ""]) {
      expect(valorPropio(dic, k)).toBeUndefined();
    }
  });
});

describe("agruparDispositivos", () => {
  const ETIQUETAS = { mobile: "Móvil", desktop: "Escritorio" };

  it("etiqueta, suma los desconocidos en un solo \"Otro\" y ordena de más a menos", () => {
    const filas = [
      { device: "desktop", n: 5 },
      { device: "tablet", n: 2 },
      { device: null, n: 1 },
      { device: "mobile", n: 7 },
      { device: "bot", n: 3 },
    ];
    expect(agruparDispositivos(filas, ETIQUETAS)).toEqual([
      { device: "Móvil", n: 7 },
      { device: "Otro", n: 6 },
      { device: "Escritorio", n: 5 },
    ]);
  });

  it("dispositivos con nombres de Object.prototype caen en \"Otro\"", () => {
    const filas = ["__proto__", "constructor", "toString", "hasOwnProperty"].map((device) => ({
      device,
      n: 1,
    }));
    expect(agruparDispositivos(filas, ETIQUETAS)).toEqual([{ device: "Otro", n: 4 }]);
  });

  it("filas con la misma etiqueta se suman; un n que no es número cuenta 0", () => {
    const filas = [
      { device: "mobile", n: "4" },
      { device: "mobile", n: 3 },
      { device: "desktop", n: "x" },
      { device: "desktop", n: null },
    ];
    expect(agruparDispositivos(filas, ETIQUETAS)).toEqual([
      { device: "Móvil", n: 7 },
      { device: "Escritorio", n: 0 },
    ]);
  });

  it("los empates quedan en el orden en que aparece cada etiqueta; acepta otra etiqueta para el resto", () => {
    const filas = [
      { device: "tablet", n: 2 },
      { device: "desktop", n: 2 },
      { device: "mobile", n: 2 },
    ];
    expect(agruparDispositivos(filas, ETIQUETAS, "Otros")).toEqual([
      { device: "Otros", n: 2 },
      { device: "Escritorio", n: 2 },
      { device: "Móvil", n: 2 },
    ]);
    expect(agruparDispositivos([], ETIQUETAS)).toEqual([]);
  });
});

/*
 * Filas con nulls: anon puede insertar en page_views/page_events filas con
 * cualquier columna opcional en null, y el RPC puede devolver null o textos
 * donde se espera un número. Ningún helper debe lanzar ni producir "null",
 * "undefined" o NaN.
 */
const NO_TEXTO = [null, undefined, "", "   ", 5, true, {}, []];

/** Ningún valor del resultado es null/undefined/NaN ni el texto "null"/"undefined"/"NaN". */
function sinBasura(x: unknown) {
  const json = JSON.stringify(x);
  expect(json).not.toMatch(/null|undefined|NaN/);
}

describe("cuenta / textoDe / filasDe", () => {
  it("cuenta: sólo números finitos y positivos; los textos numéricos valen su número", () => {
    expect(cuenta(7)).toBe(7);
    expect(cuenta("12")).toBe(12);
    expect(cuenta(" 3 ")).toBe(3);
    for (const v of [null, undefined, "", " ", "x", NaN, Infinity, -Infinity, -4, true, {}, [], 0]) {
      expect(cuenta(v)).toBe(0);
    }
  });

  it("textoDe: texto con contenido o null", () => {
    expect(textoDe("/eventos")).toBe("/eventos");
    for (const v of NO_TEXTO) expect(textoDe(v)).toBeNull();
  });

  it("filasDe: sólo los objetos de una lista", () => {
    expect(filasDe([{ a: 1 }, null, undefined, 3, "x", [1], { b: 2 }])).toEqual([{ a: 1 }, { b: 2 }]);
    for (const v of [null, undefined, "x", 3, { 0: { a: 1 } }]) expect(filasDe(v)).toEqual([]);
  });
});

describe("estadoAnalitica / fechaHoraCorta con nulls", () => {
  it("una visita sin fecha (o con data con null) es 'sin-visitas', no lanza", () => {
    for (const data of [[{ creado_at: null }], [null], [{}], [{ creado_at: "" }]]) {
      expect(
        estadoAnalitica({ error: null, data: data as unknown as { creado_at: string }[] }, AHORA),
      ).toEqual({ tipo: "sin-visitas" });
    }
  });

  it("un error con code y message null muestra un detalle legible", () => {
    expect(estadoAnalitica({ error: { code: null, message: null }, data: null }, AHORA)).toEqual({
      tipo: "error",
      detalle: "?: sin detalle",
    });
  });

  it("fechaHoraCorta no dibuja 'Invalid Date'", () => {
    for (const v of ["", "no es fecha", null, undefined]) {
      expect(fechaHoraCorta(v as unknown as string)).toBe("fecha desconocida");
    }
    expect(fechaHoraCorta("2026-12-13T15:00:00Z")).not.toMatch(/Invalid|NaN/);
  });
});

describe("paginasMasVistas / etiquetaRuta con rutas nulas", () => {
  it("junta las filas sin ruta en una sola con path null, y el panel la nombra SIN_RUTA", () => {
    const filas = [
      { path: null },
      { path: "/eventos" },
      { path: "" },
      { path: "   " },
      {},
      null,
      undefined,
      { path: 42 },
      { path: "/eventos" },
    ];
    const r = paginasMasVistas(filas, 10);
    expect(r).toEqual([
      { path: null, n: 5 },
      { path: "/eventos", n: 2 },
    ]);
    expect(r.map((p) => etiquetaRuta(p.path))).toEqual([SIN_RUTA, "/eventos"]);
    for (const v of NO_TEXTO) expect(etiquetaRuta(v as string | null)).toBe(SIN_RUTA);
  });
});

describe("vistasPorRuta", () => {
  it("descarta filas sin ruta, suma las repetidas y cuenta 0 lo que no es número", () => {
    const m = vistasPorRuta([
      { path: null, n: 3 },
      { path: "/eventos", n: 2 },
      { path: "/eventos", n: "4" },
      { path: "/nosotros", n: null },
      { path: "", n: 9 },
      { n: 1 },
      null,
      "x",
      { path: "__proto__", n: 1 },
      { path: "/grupos/coro-juventud", n: "x" },
    ]);
    expect([...m]).toEqual([
      ["/eventos", 6],
      ["/nosotros", 0],
      ["__proto__", 1],
      ["/grupos/coro-juventud", 0],
    ]);
    for (const k of m.keys()) expect(typeof k).toBe("string");
  });

  it("lo que no es una lista da un Map vacío", () => {
    for (const v of [null, undefined, "x", 3, {}]) expect(vistasPorRuta(v).size).toBe(0);
  });
});

describe("sumarPorEtiqueta", () => {
  const filas = [
    { motivo: null, n: 2 },
    { motivo: "Salud", n: "3" },
    { motivo: "", n: 1 },
    { motivo: "Familia", n: null },
    { motivo: "Salud", n: 1 },
    { n: 5 },
    null,
    { motivo: "constructor", n: 1 },
  ];

  it("una etiqueta vacía pasa a la de reemplazo; suma, ordena y no deja null ni NaN", () => {
    const r = sumarPorEtiqueta(filas, "motivo", "Otros");
    expect(r).toEqual([
      { etiqueta: "Otros", n: 8 },
      { etiqueta: "Salud", n: 4 },
      { etiqueta: "constructor", n: 1 },
      { etiqueta: "Familia", n: 0 },
    ]);
    sinBasura(r);
  });

  it("sin reemplazo (null), las filas sin etiqueta se descartan", () => {
    expect(sumarPorEtiqueta(filas, "motivo", null)).toEqual([
      { etiqueta: "Salud", n: 4 },
      { etiqueta: "constructor", n: 1 },
      { etiqueta: "Familia", n: 0 },
    ]);
    expect(sumarPorEtiqueta(null, "motivo", "Otros")).toEqual([]);
  });
});

describe("agruparDispositivos con nulls", () => {
  it("device vacío o que no es texto cae en Otro; filas que no son objetos se ignoran", () => {
    const r = agruparDispositivos(
      [{ device: "", n: 1 }, { device: 7, n: 2 }, { n: 3 }, null, "x", { device: "mobile", n: null }],
      { mobile: "Móvil" },
    );
    expect(r).toEqual([
      { device: "Otro", n: 6 },
      { device: "Móvil", n: 0 },
    ]);
    sinBasura(r);
    expect(agruparDispositivos(null, { mobile: "Móvil" })).toEqual([]);
  });
});
