/**
 * Qué se loguea de un error de la BD o de algo lanzado en las rutas públicas
 * (/api/peticion, /api/visita). Los logs de Vercel nunca deben llevar lo que
 * escribió la persona (nombre, teléfono, petición, mensaje).
 */

/**
 * Códigos cuyo mensaje sólo nombra tablas, columnas o reglas, nunca valores.
 * Otros copian el valor rechazado en el mensaje (22P02 'invalid input syntax
 * for type …: "…"', 22003 'value "…" is out of range…', o un P0001 de un
 * trigger que hace raise con el valor), y `details` (que nunca se loguea)
 * trae la fila completa en un 23514 o un 23502.
 */
export const MENSAJE_SIN_DATOS: ReadonlySet<string> = new Set([
  "42501", // RLS o permisos
  "23514", // CHECK: nombra la regla
  "23502", // NOT NULL: nombra la columna
  "23505", // UNIQUE: nombra la restricción
  "22001", // texto más largo que la columna
  "42703", // columna inexistente
  "42P01", // tabla inexistente
  "PGRST204", // columna fuera del caché de esquema
  "PGRST205", // tabla fuera del caché de esquema
]);

/** Lo que se loguea de un error de la BD: el código y, si es seguro, el mensaje. */
export function errorParaLog(error: { code?: string; message?: string }): string[] {
  const codigo = error.code || "sin-codigo";
  return MENSAJE_SIN_DATOS.has(codigo) && error.message
    ? [codigo, error.message.slice(0, 300)]
    : [codigo];
}

/** Mensaje de algo lanzado: sólo el de un Error (otro valor podría traer los datos). */
export const causa = (e: unknown): string =>
  e instanceof Error ? e.message : "error desconocido";
