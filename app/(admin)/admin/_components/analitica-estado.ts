/**
 * Estado de la analítica para el Dashboard y Analíticas, y funciones puras
 * de conteo y de fechas que también usa /api/impacto.
 *
 * El estado se decide con una lectura real (GET de la visita más reciente), no con un
 * conteo HEAD: supabase-js convierte el 404 de una tabla inexistente en
 * `count: null` sin error, y un error de lectura terminaba mostrándose como
 * "0 visitas · Operativo". Así se pasaron meses sin registrar nada.
 */

export type EstadoAnalitica =
  | { tipo: "ok"; ultima: string }
  | { tipo: "inactiva"; ultima: string }
  | { tipo: "sin-visitas" }
  | { tipo: "sin-tabla"; detalle: string }
  | { tipo: "error"; detalle: string };

type ErrorBD = { code?: string | null; message?: string | null };

/** 42P01: tabla inexistente · PGRST205: la API no la encuentra. */
export const FALTA_TABLA = new Set(["42P01", "PGRST205"]);

/** Sin visitas en 72 h se avisa: puede ser falta de tráfico o un fallo. */
export const INACTIVA_MS = 72 * 3600 * 1000;

/** La API entrega como máximo 1000 filas por consulta. */
export const MAX_FILAS = 1000;

export function detalleError(e: ErrorBD): string {
  return `${e.code || "?"}: ${e.message || "sin detalle"}`;
}

export function estadoAnalitica(
  sonda: { error: ErrorBD | null; data: { creado_at: string }[] | null },
  ahora: number,
): EstadoAnalitica {
  if (sonda.error) {
    const detalle = detalleError(sonda.error);
    return FALTA_TABLA.has(sonda.error.code ?? "")
      ? { tipo: "sin-tabla", detalle }
      : { tipo: "error", detalle };
  }
  const ultima = textoDe(sonda.data?.[0]?.creado_at);
  if (!ultima) return { tipo: "sin-visitas" };
  const t = Date.parse(ultima);
  return Number.isFinite(t) && ahora - t > INACTIVA_MS
    ? { tipo: "inactiva", ultima }
    : { tipo: "ok", ultima };
}

/** ¿Se pueden leer las visitas? (aunque sean 0). */
export function legible(a: EstadoAnalitica): boolean {
  return a.tipo !== "sin-tabla" && a.tipo !== "error";
}

export function ultimaVisita(a: EstadoAnalitica): string | null {
  return a.tipo === "ok" || a.tipo === "inactiva" ? a.ultima : null;
}

/** Fecha y hora cortas en español; una fecha ilegible no dibuja "Invalid Date". */
export function fechaHoraCorta(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "fecha desconocida";
  return new Date(t).toLocaleString("es-CL", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/*
 * Lectura defensiva de lo que llega de page_views/page_events o del RPC.
 * anon puede insertar filas con cualquier columna opcional en null (path,
 * session_id, referrer, device, city, utm_*, duration_ms…), y un RPC puede
 * devolver null o textos donde se espera un número. Ningún panel debe lanzar
 * ni dibujar "null", "undefined" o NaN por eso.
 */

/**
 * Un conteo: número finito y positivo. "12" (bigint como texto) vale 12;
 * null, undefined, "x", NaN, Infinity, negativos, booleanos y objetos valen 0.
 */
export function cuenta(v: unknown): number {
  const n =
    typeof v === "number"
      ? v
      : typeof v === "string" && v.trim() !== ""
        ? Number(v)
        : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Un texto con algo más que espacios, o null (null, "", "  ", números…). */
export function textoDe(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

/** Las filas-objeto de una lista; lo que no es lista o no es objeto se ignora. */
export function filasDe(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (x): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x),
  );
}

/** Lo que se muestra en lugar de una ruta vacía o nula. */
export const SIN_RUTA = "(sin ruta)";

/** Texto visible de una ruta: nunca "null" ni una celda vacía. */
export function etiquetaRuta(path: string | null | undefined): string {
  return textoDe(path) ?? SIN_RUTA;
}

/**
 * Visitas por página, de más a menos vista (los empates quedan en el orden en
 * que llegan las filas). Se cuenta con un Map y no con un objeto `{}`: una
 * ruta "constructor" o "toString" (cualquiera puede registrar una visita)
 * leía miembros de Object.prototype y dejaba conteos basura. Las filas sin
 * ruta (null, "" o sólo espacios) se juntan en una sola con `path: null`; el
 * panel la muestra con etiquetaRuta().
 */
export function paginasMasVistas(
  filas: readonly ({ path?: unknown } | null | undefined)[],
  max: number,
): { path: string | null; n: number }[] {
  const conteo = new Map<string | null, number>();
  for (const f of filas) {
    if (!f) continue;
    const path = textoDe(f.path);
    conteo.set(path, (conteo.get(path) ?? 0) + 1);
  }
  return [...conteo]
    .map(([path, n]) => ({ path, n }))
    .sort((a, b) => b.n - a.n)
    .slice(0, max);
}

/**
 * Vistas por ruta a partir de las filas { path, n } del RPC. Se suman las
 * rutas repetidas y se descartan las filas sin ruta: no son de ninguna página
 * ni ministerio, y una clave null rompía /api/impacto (p.startsWith).
 */
export function vistasPorRuta(paginas: unknown): Map<string, number> {
  const porRuta = new Map<string, number>();
  for (const p of filasDe(paginas)) {
    const path = textoDe(p.path);
    if (path === null) continue;
    porRuta.set(path, (porRuta.get(path) ?? 0) + cuenta(p.n));
  }
  return porRuta;
}

/**
 * Suma las filas { [campo]: etiqueta, n } del RPC por etiqueta, de más a
 * menos (los empates, en el orden en que aparece cada etiqueta). Una etiqueta
 * vacía o nula pasa a `sinEtiqueta`; si `sinEtiqueta` es null, la fila se
 * descarta. Así no se dibuja "null" ni se repite una key de React.
 */
export function sumarPorEtiqueta(
  filas: unknown,
  campo: string,
  sinEtiqueta: string | null,
): { etiqueta: string; n: number }[] {
  const porEtiqueta = new Map<string, number>();
  for (const f of filasDe(filas)) {
    const etiqueta = textoDe(f[campo]) ?? sinEtiqueta;
    if (etiqueta === null) continue;
    porEtiqueta.set(etiqueta, (porEtiqueta.get(etiqueta) ?? 0) + cuenta(f.n));
  }
  return [...porEtiqueta]
    .map(([etiqueta, n]) => ({ etiqueta, n }))
    .sort((a, b) => b.n - a.n);
}

/**
 * ¿Las cifras de la muestra (páginas, fuentes, únicas) cubren sólo parte del
 * período? El conteo exacto (`total`) y la muestra (`nFilas`) son dos
 * lecturas distintas: entre una y otra pueden entrar visitas nuevas. Sólo
 * hubo recorte si la muestra llegó al tope de filas (`max`) Y el conteo es
 * mayor; si la muestra no llegó al tope, nada se recortó.
 */
export function esMuestraParcial(nFilas: number, total: number, max: number): boolean {
  return nFilas >= max && total > nFilas;
}

/**
 * Lee un diccionario sólo por claves PROPIAS. Las claves vienen de la BD
 * (rutas, dispositivos, roles…), donde cualquiera puede registrar una visita:
 * con dic[clave], "__proto__" o "constructor" devolvían miembros de
 * Object.prototype en vez de un texto, y React no podía dibujarlos.
 */
export function valorPropio<T>(dic: Readonly<Record<string, T>>, clave: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(dic, clave) ? dic[clave] : undefined;
}

/**
 * Visitas por dispositivo con su etiqueta ("mobile" → "Móvil"). Todo
 * dispositivo sin etiqueta (tablet, bot, null, "__proto__"…) cae en `otro`, y
 * las filas con la misma etiqueta se SUMAN en una sola: si no, el panel
 * repetía "Otro" (y React, la misma key). De más a menos visitas; los empates
 * quedan en el orden en que aparece cada etiqueta. Un `n` que no es un
 * conteo válido (ver cuenta) vale 0; lo que no es una fila se ignora.
 */
export function agruparDispositivos(
  filas: unknown,
  etiquetas: Readonly<Record<string, string>>,
  otro = "Otro",
): { device: string; n: number }[] {
  const porEtiqueta = new Map<string, number>();
  for (const x of filasDe(filas)) {
    const clave = textoDe(x.device);
    const device = (clave === null ? undefined : valorPropio(etiquetas, clave)) ?? otro;
    porEtiqueta.set(device, (porEtiqueta.get(device) ?? 0) + cuenta(x.n));
  }
  return [...porEtiqueta]
    .map(([device, n]) => ({ device, n }))
    .sort((a, b) => b.n - a.n);
}

/**
 * Los últimos `n` días CALENDARIO de Chile (America/Santiago), del más
 * antiguo a hoy: clave YYYY-MM-DD (la misma con que fn_get_impacto_stats
 * agrupa la serie) y etiqueta corta ("05-abr").
 *
 * Se avanza por fecha, no restando 24 h: en los cambios de horario el día
 * dura 23 o 25 horas, y restar 24 h repetía un día (abril) o se saltaba uno
 * (septiembre) en la tendencia de Impacto.
 */
export function diasCalendario(
  ahoraMs: number,
  n: number,
): { key: string; label: string }[] {
  // La fecha de hoy en Chile, por partes (no depende del formato del idioma).
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date(ahoraMs));
  const parte = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value);
  const [y, m, d] = [parte("year"), parte("month"), parte("day")];

  // Cada día es el mediodía UTC de su fecha y se formatea en UTC, que no
  // tiene horario de verano. Date.UTC corrige días ≤ 0 (cambia de mes/año).
  const etiqueta = new Intl.DateTimeFormat("es-CL", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
  });
  return Array.from({ length: n }, (_, i) => {
    const dt = new Date(Date.UTC(y, m - 1, d - (n - 1 - i), 12));
    return { key: dt.toISOString().slice(0, 10), label: etiqueta.format(dt) };
  });
}

/** Nota de la fila "Analítica" en Estado del sistema (undefined = Operativo). */
export function notaAnalitica(a: EstadoAnalitica): string | undefined {
  switch (a.tipo) {
    case "ok":
      return undefined;
    case "inactiva":
      return `sin visitas desde ${fechaHoraCorta(a.ultima)}`;
    case "sin-visitas":
      return "sin visitas registradas";
    case "sin-tabla":
      return "sin conectar";
    case "error":
      return "error al leer";
  }
}
